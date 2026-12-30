#!/usr/bin/env node

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const width = 1920;
const height = 1080;
const focalLength = width * 0.9;
const channels = 3;

const controls = {
  pitch: { value: -38, min: -55, max: 55, help: 'Inclinación vertical. Negativo aleja la parte superior.' },
  yaw: { value: 12, min: -45, max: 45, help: 'Inclinación lateral. Positivo acerca la derecha.' },
  roll: { value: -12, min: -45, max: 45, help: 'Giro en el encuadre. Positivo gira en sentido horario.' },
  zoom: { value: 1, min: 0.25, max: 3, help: '1 llena el cuadro. Un valor menor aleja la toma y deja el fondo negro a la vista.' },
  'center-x': { value: 0.5, min: 0.05, max: 0.95, help: 'Punto central de la captura, de izquierda a derecha.' },
  'center-y': { value: 0.5, min: 0.05, max: 0.95, help: 'Punto central de la captura, de arriba hacia abajo.' },
  focus: { value: 0.42, min: 0, max: 1, help: 'Posición del foco, de la zona más cercana (0) a la más lejana (1).' },
  'focus-width': { value: 0.18, min: 0, max: 0.9, help: 'Ancho de la franja nítida como fracción del rango de profundidad.' },
  blur: { value: 16, min: 0, max: 40, help: 'Intensidad máxima del desenfoque (sigma en px a 1920 de ancho). 0 lo desactiva.' },
};

function showHelp() {
  console.log('Uso: node render-cover.mjs <entrada> <salida.webp> [opciones]');
  console.log('Exporta un WebP de 1920×1080. Los ángulos se expresan en grados (p. ej. --roll=-12).');
  for (const [name, { value, min, max, help }] of Object.entries(controls)) {
    console.log(`  --${name.padEnd(12)} ${help} [${min} a ${max}; inicial ${value}]`);
  }
}

const radians = (angle) => angle * Math.PI / 180;
const lerp = (a, b, fraction) => a + (b - a) * fraction;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

function createProjection({ pitch, yaw, roll }) {
  const [sinX, sinY, sinZ] = [pitch, yaw, roll].map((angle) => Math.sin(radians(angle)));
  const [cosX, cosY, cosZ] = [pitch, yaw, roll].map((angle) => Math.cos(radians(angle)));

  // Rotate the plane's two tangent vectors and normal in camera space.
  const [ux, uy, uz] = [cosZ * cosY, sinZ * cosY, -sinY];
  const [vx, vy, vz] = [cosZ * sinY * sinX - sinZ * cosX, sinZ * sinY * sinX + cosZ * cosX, cosY * sinX];
  const [nx, ny, nz] = [cosZ * sinY * cosX + sinZ * sinX, sinZ * sinY * cosX - cosZ * sinX, cosY * cosX];

  return (screenX, screenY) => {
    const rayX = (screenX - width / 2) / focalLength;
    const rayY = (screenY - height / 2) / focalLength;
    const denominator = nx * rayX + ny * rayY + nz;
    if (denominator <= 0.01) {
      throw new Error('El plano cruza el horizonte del encuadre. Reduce la inclinación.');
    }

    // Intersect a ray with the plane, then project the hit onto its image axes.
    const depth = focalLength * nz / denominator;
    const x = depth * (ux * rayX + uy * rayY + uz) - focalLength * uz;
    const y = depth * (vx * rayX + vy * rayY + vz) - focalLength * vz;
    return { x, y, depth };
  };
}

function renderPlane(source, project, settings) {
  const { width: sourceWidth, height: sourceHeight } = source.info;
  const sourceCenterX = sourceWidth * settings['center-x'] - 0.5;
  const sourceCenterY = sourceHeight * settings['center-y'] - 0.5;
  const corners = [project(0, 0), project(width, 0), project(0, height), project(width, height)];

  // Fitting the four corners defines 1× as the smallest zoom that fills the
  // frame. Lower values reveal the black background around the plane.
  const scale = Math.min(
    (sourceCenterX + 0.5) / -Math.min(...corners.map(({ x }) => x)),
    (sourceWidth - 0.5 - sourceCenterX) / Math.max(...corners.map(({ x }) => x)),
    (sourceCenterY + 0.5) / -Math.min(...corners.map(({ y }) => y)),
    (sourceHeight - 0.5 - sourceCenterY) / Math.max(...corners.map(({ y }) => y)),
  ) / settings.zoom;

  let nearest = Infinity;
  let farthest = -Infinity;
  const pixels = Buffer.alloc(width * height * channels);
  const depths = new Float32Array(width * height);

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const index = row * width + col;
      const { x, y, depth } = project(col + 0.5, row + 0.5);
      const sampleX = sourceCenterX + x * scale;
      const sampleY = sourceCenterY + y * scale;
      const edge = Math.min(
        sampleX + 0.5,
        sourceWidth - 0.5 - sampleX,
        sampleY + 0.5,
        sourceHeight - 0.5 - sampleY,
      );
      const coverage = settings.zoom < 1 ? clamp(0.5 + edge / scale, 0, 1) : 1;
      depths[index] = depth;
      if (coverage === 0) continue;

      nearest = Math.min(nearest, depth);
      farthest = Math.max(farthest, depth);
      const sx = clamp(sampleX, 0, sourceWidth - 1);
      const sy = clamp(sampleY, 0, sourceHeight - 1);
      const left = Math.floor(sx);
      const top = Math.floor(sy);
      const right = Math.min(left + 1, sourceWidth - 1);
      const bottom = Math.min(top + 1, sourceHeight - 1);
      const dx = sx - left;
      const dy = sy - top;
      const tl = (top * sourceWidth + left) * channels;
      const tr = (top * sourceWidth + right) * channels;
      const bl = (bottom * sourceWidth + left) * channels;
      const br = (bottom * sourceWidth + right) * channels;

      for (let channel = 0; channel < channels; channel++) {
        const upper = lerp(source.data[tl + channel], source.data[tr + channel], dx);
        const lower = lerp(source.data[bl + channel], source.data[br + channel], dx);
        pixels[index * channels + channel] = Math.round(lerp(upper, lower, dy) * coverage);
      }
    }
  }

  return { pixels, depths, nearest, depthRange: farthest - nearest };
}

const raw = { width, height, channels };

async function applyDepthOfField({ pixels, depths, nearest, depthRange }, { focus, 'focus-width': focusWidth, blur }) {
  if (blur < 0.3 || depthRange <= 0) return pixels;

  // Interpolate Gaussian levels per pixel to vary softness continuously with depth.
  const sigmas = [blur / 8, blur / 4, blur / 2, blur].filter((sigma) => sigma >= 0.3);
  const layers = [pixels, ...await Promise.all(sigmas.map((sigma) => (
    sharp(pixels, { raw }).blur(sigma).raw().toBuffer()
  )))];
  const levels = [0, ...sigmas];
  const result = Buffer.alloc(pixels.length);
  const halfWidth = focusWidth / 2;
  const falloff = Math.max(focus, 1 - focus) - halfWidth;

  for (let index = 0; index < depths.length; index++) {
    const depth = (depths[index] - nearest) / depthRange;
    const distance = clamp((Math.abs(depth - focus) - halfWidth) / falloff, 0, 1);
    const sigma = blur * distance;
    let upper = 1;
    while (levels[upper] < sigma) upper++;
    const lower = upper - 1;
    const fraction = (sigma - levels[lower]) / (levels[upper] - levels[lower]);
    for (let channel = 0; channel < channels; channel++) {
      const offset = index * channels + channel;
      result[offset] = Math.round(lerp(layers[lower][offset], layers[upper][offset], fraction));
    }
  }

  return result;
}

async function main() {
  const options = Object.fromEntries(Object.keys(controls).map((name) => [name, { type: 'string' }]));
  const { values, positionals: [input, output, ...extra] } = parseArgs({
    allowPositionals: true,
    options: { ...options, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) {
    showHelp();
    return;
  }
  if (!input || !output || extra.length || path.extname(output).toLowerCase() !== '.webp') {
    throw new Error('Indica una imagen de entrada y un archivo de salida .webp. Usa --help para ver las opciones.');
  }

  const settings = Object.fromEntries(Object.entries(controls).map(([name, { value, min, max }]) => {
    const supplied = values[name];
    const number = supplied === undefined ? value : Number(supplied.trim() || NaN);
    if (!Number.isFinite(number) || number < min || number > max) {
      throw new Error(`--${name} debe ser un número entre ${min} y ${max}.`);
    }
    return [name, number];
  }));

  const source = await sharp(input)
    .autoOrient()
    .flatten({ background: '#101820' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const plane = renderPlane(source, createProjection(settings), settings);
  const pixels = await applyDepthOfField(plane, settings);
  const webp = await sharp(pixels, { raw }).webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer();

  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, webp, { flag: 'wx' });
  console.log(`${output} · ${width}×${height} · ${Math.round(webp.byteLength / 1024)} KiB`);
}

try {
  await main();
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'El archivo de salida ya existe. Elige otro nombre.' : error.message);
  process.exitCode = 1;
}

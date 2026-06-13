// Entry point: renderer, screen state machine (menu / base / raid), main loop.

import * as THREE from 'three';
import { loadSave, persist, resetSave } from './save.js';
import { renderBase } from './base.js';
import { Raid } from './raid.js';
import { Hud } from './hud.js';
import { input } from './input.js';
import { sfx, setVolume, getVolume } from './audio.js';

const $ = (id) => document.getElementById(id);

// ---- Renderer & scene --------------------------------------------------------
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.1, 600);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// ---- Game state ----------------------------------------------------------------
let save = loadSave();
const hud = new Hud();
let raid = null;
let state = 'menu';

function showScreen(name) {
  state = name;
  for (const id of ['screen-menu', 'screen-base', 'screen-raid']) {
    $(id).classList.toggle('hidden', id !== `screen-${name}`);
  }
}

function goMenu() {
  $('menu-stats').textContent = save.stats.raids > 0
    ? `${save.stats.extracts} extraction${save.stats.extracts === 1 ? '' : 's'} · ${save.stats.kills} ARC kills · ${save.stats.deaths} deaths`
    : 'A solo raider against the machines. Loot. Fight. Extract. Craft.';
  showScreen('menu');
}

function goBase() {
  persist(save);
  renderBase(save);
  showScreen('base');
}

function startRaid() {
  persist(save);
  showScreen('raid');
  raid = new Raid(scene, camera, canvas, hud, save, () => {
    // Raid finished (extract/death/abandon) — summary overlay is showing;
    // cleanup happens when the player clicks Continue.
    persist(save);
  });
  input.requestLock(canvas);
}

function endRaidCleanup() {
  if (!raid) return;
  hud.hideSummary();
  hud.hide();
  raid.dispose();
  raid = null;
  scene.background = new THREE.Color(0x0a0d12);
  goBase();
}

// ---- Menu wiring ------------------------------------------------------------------
$('btn-play').addEventListener('click', () => { sfx.unlock(); sfx.click(); goBase(); });

let resetArmed = false;
$('btn-reset').addEventListener('click', () => {
  sfx.click();
  if (!resetArmed) {
    resetArmed = true;
    $('btn-reset').textContent = 'Really wipe save?';
    setTimeout(() => { resetArmed = false; $('btn-reset').textContent = 'Reset Save'; }, 3000);
  } else {
    save = resetSave();
    resetArmed = false;
    $('btn-reset').textContent = 'Reset Save';
    goMenu();
  }
});

$('btn-help').addEventListener('click', () => { sfx.click(); $('help-overlay').classList.remove('hidden'); });
$('btn-help-close').addEventListener('click', () => { sfx.click(); $('help-overlay').classList.add('hidden'); });

for (const slider of [$('vol-slider'), $('vol-slider-2')]) {
  slider.value = getVolume();
  slider.addEventListener('input', () => {
    setVolume(parseFloat(slider.value));
    for (const other of [$('vol-slider'), $('vol-slider-2')]) other.value = slider.value;
  });
}

// ---- Base wiring --------------------------------------------------------------------
$('btn-deploy').addEventListener('click', () => { sfx.click(); startRaid(); });
$('btn-base-menu').addEventListener('click', () => { sfx.click(); goMenu(); });

// ---- Raid overlay wiring ---------------------------------------------------------------
$('btn-continue').addEventListener('click', () => { sfx.click(); endRaidCleanup(); });
$('btn-resume').addEventListener('click', () => { sfx.click(); raid?.setPaused(false); });
$('btn-abandon').addEventListener('click', () => { sfx.click(); raid?.abandon(); });

canvas.addEventListener('click', () => {
  if (raid && !raid.paused && !raid.ending && hud.activePanel === null && raid.player.alive) {
    input.requestLock(canvas);
  }
});

// Esc exits pointer lock; treat that as pausing (unless a panel/summary is open).
input.onLockChange = (locked) => {
  if (!locked && raid && !raid.ending && raid.player.alive && hud.activePanel === null && !raid.paused) {
    raid.setPaused(true);
  }
};

// ---- Main loop ----------------------------------------------------------------------------
const clock = new THREE.Clock();

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, clock.getDelta());
  if (raid && state === 'raid') {
    raid.update(dt);
    renderer.render(scene, camera);
  }
  input.endFrame();
}

scene.background = new THREE.Color(0x0a0d12);
goMenu();
tick();

// Debug/testing handle (also handy in the devtools console).
window.__SCRAPFALL__ = {
  get save() { return save; },
  get raid() { return raid; },
  get state() { return state; },
  input,
};

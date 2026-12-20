import * as THREE from 'three';
import type { GameState } from '../core/state';
import type { GameData } from '../data';

/** The three.js view: draws the game state, never changes it. */
export class DemoView {
  readonly #renderer: THREE.WebGLRenderer;
  readonly #scene = new THREE.Scene();
  readonly #camera: THREE.PerspectiveCamera;
  readonly #cube: THREE.Mesh;
  readonly #host: HTMLElement;
  readonly #data: GameData;

  constructor(host: HTMLElement, data: GameData) {
    this.#host = host;
    this.#data = data;
    this.#renderer = new THREE.WebGLRenderer({ antialias: true });
    this.#renderer.setClearColor(data.scene.background);
    host.appendChild(this.#renderer.domElement);

    this.#camera = new THREE.PerspectiveCamera(data.scene.cameraFovDeg, 1, 0.1, 100);
    this.#camera.position.set(0, data.cube.size * 0.6, data.scene.cameraDistance);
    this.#camera.lookAt(0, 0, 0);

    // Sized from the data's edge length: what you see is what the rules use.
    const { size } = data.cube;
    this.#cube = new THREE.Mesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshStandardMaterial({ color: data.cube.colour }),
    );
    this.#scene.add(this.#cube);

    this.#scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(2, 4, 3);
    this.#scene.add(sun);

    this.resize();
  }

  /** Fits the canvas to its host, with the pixel ratio capped for cheap phones. */
  resize(): void {
    const width = Math.max(1, this.#host.clientWidth);
    const height = Math.max(1, this.#host.clientHeight);
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.#data.scene.maxPixelRatio));
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
  }

  /** The pixel ratio it draws at now (for the frame-rate log). */
  get pixelRatio(): number {
    return this.#renderer.getPixelRatio();
  }

  render(state: GameState): void {
    this.#cube.rotation.set(state.angle * 0.5, state.angle, 0);
    this.#renderer.render(this.#scene, this.#camera);
  }
}

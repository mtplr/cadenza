// Geometry helpers.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/**
 * Rounded box from y0 to y1 whose half width and half depth go linearly from bottom to top.
 * Normals are transformed with the taper, so the rounded edges stay smooth.
 */
export function taperedBox({ y0, y1, halfWidth: [w0, w1], halfDepth: [d0, d1], radius = 0.06 }) {
  const height = y1 - y0;
  const geometry = new RoundedBoxGeometry(2, height, 2, 5, radius);
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const n = new THREE.Vector3();
  const dw = (w1 - w0) / height;
  const dd = (d1 - d0) / height;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const fw = w0 + dw * (y + height / 2);
    const fd = d0 + dd * (y + height / 2);
    // the box is built with half sizes 1, so the corner radius is corrected for the taper
    const sx = Math.sign(x) * (fw - (1 - Math.abs(x)));
    const sz = Math.sign(z) * (fd - (1 - Math.abs(z)));
    position.setXYZ(i, sx, y + (y0 + y1) / 2, sz);
    n.fromBufferAttribute(normal, i);
    const flatX = Math.abs(x) > 1 - radius ? 1 : 0;
    const flatZ = Math.abs(z) > 1 - radius ? 1 : 0;
    n.y -= n.x * Math.sign(x) * dw * flatX + n.z * Math.sign(z) * dd * flatZ;
    n.normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  position.needsUpdate = true;
  geometry.computeBoundingSphere();
  return geometry;
}

/** Flat trapezoid with undistorted UVs inside the given width. */
export function trapezoid({ y0, y1, half0, half1, width }) {
  const geometry = new THREE.BufferGeometry();
  const points = [[-half0, y0], [half0, y0], [half1, y1], [-half1, y1]];
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points.flatMap(([x, y]) => [x, y, 0]), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(points.flatMap(([x, y]) => [x / width + 0.5, (y - y0) / (y1 - y0)]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

/** The butterfly plate of the winding key: two rounded wings with their holes, shaft along x. */
export function keyPlate() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.05);
  shape.bezierCurveTo(0.005, -0.13, 0.015, -0.225, 0.085, -0.225);
  shape.bezierCurveTo(0.165, -0.225, 0.165, -0.075, 0.095, -0.028);
  shape.quadraticCurveTo(0.075, 0, 0.095, 0.028);
  shape.bezierCurveTo(0.165, 0.075, 0.165, 0.225, 0.085, 0.225);
  shape.bezierCurveTo(0.015, 0.225, 0.005, 0.13, 0, 0.05);
  shape.closePath();
  for (const y of [-0.13, 0.13]) shape.holes.push(new THREE.Path().absellipse(0.072, y, 0.038, 0.045, 0, Math.PI * 2, true));
  const depth = 0.03;
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 4, curveSegments: 32 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

/** A milled wheel with its axis along x. */
export function knurled({ radius, length, teeth }) {
  const points = Array.from({ length: teeth * 2 }, (_, i) => {
    const angle = (i * Math.PI) / teeth;
    const r = i % 2 ? radius * 0.93 : radius;
    return new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
  });
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: length, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
  geometry.translate(0, 0, -length / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

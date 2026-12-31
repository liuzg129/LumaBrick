import * as THREE from 'three'

// 全屏平面使用裁剪空间坐标。viewport 以逻辑像素计，避免像素比改变点阵间距。
export function createBackground() {
  const viewport = new THREE.Vector2()
  const material = new THREE.ShaderMaterial({
    uniforms: { viewport: { value: viewport } },
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec2 offset;
      uniform vec2 viewport;
      void main() {
        offset = position.xy * viewport * 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 offset;
      uniform vec2 viewport;
      void main() {
        float side = min(viewport.x, viewport.y);
        float radius = length(offset);
        float dial = side * 0.36;
        // 渐变与点阵的颜色直接使用屏幕 sRGB 值。
        vec3 rgb = mix(vec3(32., 53., 104.), vec3(9., 14., 27.),
                       min(radius / (side * 0.62), 1.0));
        float dotDist = length(mod(offset + 12.0, 24.0) - 12.0);
        rgb = mix(rgb, vec3(149., 186., 255.), 0.13 * (1.0 - smoothstep(0.5, 1.3, dotDist)));

        // 仅在表盘边沿计算角度，每 5 度一格。
        if (radius < side * 0.4) rgb += vec3(2., 3., 5.);
        float edge = dial - radius;
        float ring = 1.0 - smoothstep(0.1, 1.0, abs(edge));
        if (edge > 0.0 && edge < dial * 0.03) {
          float stepAngle = radians(5.0);
          float angle = atan(offset.y, offset.x);
          float dist = abs(mod(angle + stepAngle * 0.5, stepAngle) - stepAngle * 0.5) * radius;
          rgb = mix(rgb, vec3(144., 182., 255.), 0.46 * (1.0 - smoothstep(0.1, 1.0, dist)));
        }
        rgb = mix(rgb, vec3(134., 159., 252.), 0.19 * ring);
        gl_FragColor = vec4(rgb / 255.0, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return { mesh, viewport }
}

/* ============ 地图注册表 & 切换 ============ */
const MAPS = {
  depot: {
    name: '货运堆场', desc: '工业区 · 货柜与仓库', w: 70, d: 45, theme: 'depot',
    targets: [[-15, 18, 1.2], [0, 13, 3.2], [18, -2, 1.2]],
    build: buildDepot,
    swatch: 'linear-gradient(90deg,#3d5c78,#c8b594,#e8c795)',
  },
  town: {
    name: '荒漠小镇', desc: '黄沙土坯房 · 黄昏', w: 64, d: 42, theme: 'town',
    targets: [[-18, 17, 1.2], [0, 16, 3.2], [18, -2, 1.2]],
    build: buildTown,
    swatch: 'linear-gradient(90deg,#6a6f86,#e8b078,#b98a62)',
  },
  snow: {
    name: '雪地哨所', desc: '雪原哨塔 · 冷光', w: 64, d: 42, theme: 'snow',
    targets: [[-18, 17, 1.2], [0, 16, 3.2], [18, -2, 1.2]],
    build: buildSnowOutpost,
    swatch: 'linear-gradient(90deg,#8fa0b2,#eef2f5,#bfc9d3)',
  },
}

function switchMap(mapId) {
  const m = MAPS[mapId]
  if (!m) return
  currentMapId = mapId
  // 清掉旧地图
  if (MAP_ROOT) {
    scene.remove(MAP_ROOT)
    MAP_ROOT.traverse(o => {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose()
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const mt of mats) { if (mt && mt.dispose) mt.dispose() }
      }
    })
  }
  MAP_ROOT = new THREE.Group()
  scene.add(MAP_ROOT)
  colliders.length = 0
  wallMeshes.length = 0
  ARENA.w = m.w; ARENA.d = m.d
  applyTheme(m.theme)
  m.build()
  addSpawnMarkers()
  collectWalls()
  setupWeather(m.theme)
  resetTargets()
  updateMapUI()
  dlog('地图：' + m.name)
}

function addSpawnMarkers() {
  const ax = -ARENA.w * 0.36, az = -ARENA.d * 0.26
  addGroundDecal(spawnMarkerCanvas('A'), 2.6, 2.6, ax, az)
  addGroundDecal(spawnMarkerCanvas('B'), 2.6, 2.6, -ax, -az)
}

/* ============ 雪天粒子（只有雪地地图开） ============ */
function setupWeather(themeKey) {
  if (snowPoints) {
    scene.remove(snowPoints)
    snowPoints.geometry.dispose(); snowPoints.material.dispose(); snowPoints = null
  }
  if (themeKey !== 'snow') return
  const N = 1400
  const geo = new THREE.BufferGeometry()
  const arr = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    arr[i * 3] = (Math.random() - .5) * 44
    arr[i * 3 + 1] = Math.random() * 16
    arr[i * 3 + 2] = (Math.random() - .5) * 44
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true })
  snowPoints = new THREE.Points(geo, mat)
  snowPoints.frustumCulled = false
  scene.add(snowPoints)
}

function updateWeather(dt) {
  if (!snowPoints) return
  const pos = snowPoints.geometry.attributes.position
  const a = pos.array
  const n = pos.count
  const px = me ? me.pos.x : 0, pz = me ? me.pos.z : 0
  const t = performance.now() * 0.001
  for (let i = 0; i < n; i++) {
    const j = i * 3
    a[j + 1] -= dt * (1.8 + (i % 5) * 0.25)
    a[j] += dt * (0.5 + Math.sin(t + i) * 0.35)
    a[j + 2] += dt * 0.25
    if (a[j + 1] < 0) {
      a[j + 1] = 14 + Math.random() * 3
      a[j] = (Math.random() - .5) * 44
      a[j + 2] = (Math.random() - .5) * 44
    }
    if (a[j] > 22) a[j] -= 44
  }
  pos.needsUpdate = true
  snowPoints.position.set(px, 0, pz)
}

/* ============ 通用地图部件：外墙 / 土坯房 / 土塔 / 集市摊 / 瞭望塔 ============ */
function buildPerimeterWalls(opts) {
  const o = opts || {}
  const halfW = ARENA.w / 2, halfD = ARENA.d / 2
  const wallH = o.h || 3.0, wallT = o.t || 0.5
  const capCol = o.capColor != null ? o.capColor : 0xc2bcae
  const baseCol = o.baseColor != null ? o.baseColor : 0x6f6a60
  const texName = o.tex || 'concrete'
  const wallColor = o.wallColor != null ? o.wallColor : 0xffffff
  const pillarColor = o.pillarColor != null ? o.pillarColor : 0xc8c2b4
  const sm = o.snowCap ? new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.88, metalness: 0 }) : null
  const mk = (w, d, x, z) => {
    const rep = Math.max(2, Math.round(Math.max(w, d) / 1.5))
    addBox({ w, h: wallH, d, x, y: wallH / 2, z, mat: L(texName, rep, 2, { color: wallColor }), collide: false, solid: true })
    addBox({ w: w + (w > d ? 0 : 0.24), h: 0.16, d: d + (d > w ? 0 : 0.24), x, y: wallH + 0.08, z, mat: L(texName, rep, 1, { color: capCol }), collide: false, solid: false, cast: false })
    if (sm) addBox({ w: w + (w > d ? 0 : 0.3), h: 0.09, d: d + (d > w ? 0 : 0.3), x, y: wallH + 0.2, z, mat: sm, collide: false, solid: false, cast: false })
    addBox({ w: w + 0.14, h: 0.38, d: d + 0.14, x, y: 0.19, z, mat: new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.9 }), collide: false, solid: false, cast: false })
  }
  mk(ARENA.w + 1.4, wallT, 0, -halfD - wallT / 2)
  mk(ARENA.w + 1.4, wallT, 0, halfD + wallT / 2)
  mk(wallT, ARENA.d + 1.4, -halfW - wallT / 2, 0)
  mk(wallT, ARENA.d + 1.4, halfW + wallT / 2, 0)
  const pilMat = L(texName, 1, 2, { color: pillarColor })
  const step = o.pillarStep || 10
  for (let px = -halfW; px <= halfW; px += step) {
    for (const pz of [-halfD - wallT / 2, halfD + wallT / 2]) {
      addBox({ w: 0.8, h: wallH + 0.4, d: 0.8, x: px, y: (wallH + 0.4) / 2, z: pz, mat: pilMat, collide: false, solid: true })
      if (sm) addBox({ w: 0.86, h: 0.08, d: 0.86, x: px, y: wallH + 0.44, z: pz, mat: sm, collide: false, solid: false, cast: false })
    }
  }
  for (let pz = -halfD + 7.5; pz <= halfD - 7.5; pz += 9) {
    for (const px of [-halfW - wallT / 2, halfW + wallT / 2]) {
      addBox({ w: 0.8, h: wallH + 0.4, d: 0.8, x: px, y: (wallH + 0.4) / 2, z: pz, mat: pilMat, collide: false, solid: true })
      if (sm) addBox({ w: 0.86, h: 0.08, d: 0.86, x: px, y: wallH + 0.44, z: pz, mat: sm, collide: false, solid: false, cast: false })
    }
  }
}

// 土坯/混凝土小屋：有门洞、两侧可翻越窗洞、平屋顶
function buildHut(x, z, w, d, h, opt) {
  opt = opt || {}
  const t = 0.32
  const wallColor = opt.wallColor != null ? opt.wallColor : 0xe0c293
  const wallMat = L('concrete', Math.max(2, Math.round(w / 3.2)), Math.max(1, Math.round(h / 2.6)), { color: wallColor })
  const doorW = 1.8, winW = 1.6
  const doorSide = opt.door === 'n' ? -1 : 1   // 默认南面(+z)
  // 南北墙（带门洞 / 背墙）
  for (const side of [-1, 1]) {
    const zz = z + side * d / 2
    if (side === doorSide) {
      const segW = (w - doorW) / 2
      addBox({ w: segW, h, d: t, x: x - (doorW / 2 + segW / 2), y: h / 2, z: zz, mat: wallMat, collide: true })
      addBox({ w: segW, h, d: t, x: x + (doorW / 2 + segW / 2), y: h / 2, z: zz, mat: wallMat, collide: true })
      // 门楣
      const lintelH = h - 2.3
      if (lintelH > 0.05) addBox({ w: doorW + 0.1, h: lintelH, d: t, x, y: 2.3 + lintelH / 2, z: zz, mat: wallMat, collide: false })
      const fm = new THREE.MeshStandardMaterial({ color: 0x4e3a24, roughness: 0.85 })
      addBox({ w: 0.14, h: 2.3, d: t + 0.08, x: x - doorW / 2, y: 1.15, z: zz, mat: fm, collide: false, solid: false })
      addBox({ w: 0.14, h: 2.3, d: t + 0.08, x: x + doorW / 2, y: 1.15, z: zz, mat: fm, collide: false, solid: false })
    } else {
      addBox({ w, h, d: t, x, y: h / 2, z: zz, mat: wallMat, collide: true })
      // 背墙装饰小窗
      addBox({ w: 1.2, h: 0.9, d: 0.05, x: x + (opt.winOff || 0), y: 1.65, z: zz + side * (t / 2 + 0.01), mat: new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.9 }), collide: false, solid: false, cast: false })
    }
  }
  // 东西墙（带窗洞，可翻越）
  const winZ = opt.winZ || 0
  for (const side of [-1, 1]) {
    const xx = x + side * w / 2
    // 窗台以下
    addBox({ w: t, h: 1.1, d: d, x: xx, y: 0.55, z: z, mat: wallMat, collide: true })
    // 窗楣
    addBox({ w: t, h: h - 2.1, d: d, x: xx, y: (h + 2.1) / 2, z: z, mat: wallMat, collide: false })
    // 窗两边的墙
    const segD = (d - winW) / 2
    addBox({ w: t, h, d: segD, x: xx, y: h / 2, z: z - (winW / 2 + segD / 2), mat: wallMat, collide: true })
    addBox({ w: t, h, d: segD, x: xx, y: h / 2, z: z + (winW / 2 + segD / 2), mat: wallMat, collide: true })
    // 窗框
    const fm = new THREE.MeshStandardMaterial({ color: 0x4e3a24, roughness: 0.85 })
    addBox({ w: t + 0.1, h: 0.08, d: winW + 0.1, x: xx, y: 1.12, z, mat: fm, collide: false, solid: false })
    addBox({ w: t + 0.1, h: 0.08, d: winW + 0.1, x: xx, y: 2.1, z, mat: fm, collide: false, solid: false })
    addBox({ w: t + 0.08, h: 1.0, d: 0.08, x: xx, y: 1.6, z: z - winW / 2, mat: fm, collide: false, solid: false })
    addBox({ w: t + 0.08, h: 1.0, d: 0.08, x: xx, y: 1.6, z: z + winW / 2, mat: fm, collide: false, solid: false })
  }
  // 室内地面
  addBox({ w: w - 0.4, h: 0.06, d: d - 0.4, x, y: 0.03, z, mat: L('concrete', Math.max(2, Math.round(w / 2.2)), Math.max(2, Math.round(d / 2.2)), { color: opt.floorColor != null ? opt.floorColor : 0x8a7a60 }), collide: false, solid: true, cast: false })
  // 屋顶
  const roofCol = opt.roofColor != null ? opt.roofColor : 0x9a7a55
  addBox({ w: w + 0.7, h: 0.22, d: d + 0.7, x, y: h + 0.11, z, mat: L('concrete', Math.max(2, Math.round(w / 2.4)), Math.max(2, Math.round(d / 2.4)), { color: roofCol }), collide: false, solid: true })
  // 女儿墙（矮）
  const parMat = L('concrete', Math.max(2, Math.round(w / 3)), 1, { color: wallColor })
  addBox({ w: w + 0.7, h: 0.28, d: 0.18, x, y: h + 0.36, z: z - d / 2 - 0.26, mat: parMat, collide: false, solid: false })
  addBox({ w: w + 0.7, h: 0.28, d: 0.18, x, y: h + 0.36, z: z + d / 2 + 0.26, mat: parMat, collide: false, solid: false })
  addBox({ w: 0.18, h: 0.28, d: d + 0.7, x: x - w / 2 - 0.26, y: h + 0.36, z, mat: parMat, collide: false, solid: false })
  addBox({ w: 0.18, h: 0.28, d: d + 0.7, x: x + w / 2 + 0.26, y: h + 0.36, z, mat: parMat, collide: false, solid: false })
  // 屋顶挑出的木梁（土坯房特征）
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x5c4630, roughness: 0.85 })
  for (let i = -1; i <= 1; i++) {
    addBox({ w: 0.14, h: 0.14, d: d + 1.4, x: x + i * (w / 3.2), y: h - 0.18, z, mat: beamMat, collide: false, solid: false })
  }
  // 室内一个掩体箱
  buildCrate(x + w * 0.22, z - d * 0.18, 1.0, 0)
}

function buildAdobeTower(x, z, h) {
  const w = 3.6, d = 3.6
  const mat = L('concrete', 2, Math.max(2, Math.round(h / 2.2)), { color: 0xd9bf95 })
  addBox({ w, h, d, x, y: h / 2, z, mat, collide: true })
  const capMat = L('concrete', 2, 1, { color: 0xc2a575 })
  addBox({ w: w + 0.55, h: 0.22, d: d + 0.55, x, y: h + 0.11, z, mat: capMat, collide: false, solid: true })
  // 垛口
  for (const [dx, dz, ww, dd] of [[0, -d / 2 - 0.1, 0.9, 0.22], [0, d / 2 + 0.1, 0.9, 0.22], [-d / 2 - 0.1, 0, 0.22, 0.9], [d / 2 + 0.1, 0, 0.22, 0.9]]) {
    addBox({ w: ww, h: 0.42, d: dd, x: x + dx, y: h + 0.45, z: z + dz, mat: capMat, collide: false, solid: false })
  }
  // 木梁挑檐
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.85 })
  for (const dz of [-1.2, 1.2]) addBox({ w: w + 1.0, h: 0.12, d: 0.12, x, y: h - 0.32, z: z + dz, mat: woodMat, collide: false, solid: false })
  // 窄窗
  addBox({ w: 0.55, h: 0.9, d: 0.06, x, y: h * 0.62, z: z + d / 2 + 0.02, mat: new THREE.MeshStandardMaterial({ color: 0x1b1a17, roughness: 0.9 }), collide: false, solid: false, cast: false })
}

function buildStall(x, z, tint) {
  const fabric = L('fabric', 1, 1, { color: tint })
  const canopy = addBox({ w: 3.0, h: 0.05, d: 2.4, x, y: 2.45, z, mat: fabric, collide: false, solid: false })
  canopy.rotation.x = 0.06
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 0.85 })
  for (const sx of [-1.3, 1.3]) for (const sz of [-1.0, 1.0]) {
    addBox({ w: 0.1, h: 2.45, d: 0.1, x: x + sx, y: 1.225, z: z + sz, mat: postMat, collide: false, solid: true })
  }
  addBox({ w: 2.4, h: 0.95, d: 0.7, x, y: 0.475, z: z + 0.7, mat: L('wood', 2, 1, { color: 0xb08a5a }), collide: true })
  addBox({ w: 0.55, h: 0.45, d: 0.45, x: x - 0.6, y: 1.175, z: z + 0.7, mat: L('wood', 1, 1, { color: 0xc09a64 }), collide: false, solid: true })
  addBox({ w: 0.5, h: 0.35, d: 0.4, x: x + 0.5, y: 1.125, z: z + 0.7, mat: L('wood', 1, 1, { color: 0x9a764a }), collide: false, solid: true })
}

function buildWatchtower(x, z, H) {
  H = H || 5.4
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a545e, roughness: 0.7, metalness: 0.4 })
  for (const sx of [-1.2, 1.2]) for (const sz of [-1.2, 1.2]) {
    addBox({ w: 0.22, h: H, d: 0.22, x: x + sx, y: H / 2, z: z + sz, mat, collide: true, solid: true })
  }
  // 斜撑（视觉）
  for (const s of [-1, 1]) {
    addBox({ w: 0.1, h: 3.2, d: 0.1, x: x + s * 0.85, y: 2.2, z: z - 1.2, mat, collide: false, solid: false, rotY: 0 })
  }
  // 平台
  addBox({ w: 3.0, h: 0.18, d: 3.0, x, y: H + 0.09, z, mat: L('wood', 2, 2, { color: 0x9a7d58 }), collide: false, solid: true })
  // 栏杆
  const rail = 1.0
  for (const [dx, dz, ww, dd] of [[0, -1.45, 3.0, 0.08], [0, 1.45, 3.0, 0.08], [-1.45, 0, 0.08, 3.0], [1.45, 0, 0.08, 3.0]]) {
    addBox({ w: ww, h: 0.08, d: dd, x: x + dx, y: H + 1.0, z: z + dz, mat, collide: false, solid: false })
  }
  // 顶棚 + 积雪
  addBox({ w: 3.3, h: 0.12, d: 3.3, x, y: H + 2.25, z, mat, collide: false, solid: false })
  for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) {
    addBox({ w: 0.1, h: 2.1, d: 0.1, x: x + sx, y: H + 1.2, z: z + sz, mat, collide: false, solid: false })
  }
  addBox({ w: 3.4, h: 0.08, d: 3.4, x, y: H + 2.35, z, mat: new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.9 }), collide: false, solid: false })
  // 梯子（视觉）
  const ladMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.6, metalness: 0.5 })
  for (const sx of [-0.25, 0.25]) addBox({ w: 0.06, h: H, d: 0.06, x: x + sx, y: H / 2, z: z - 1.35, mat: ladMat, collide: false, solid: false })
  for (let i = 1; i < 8; i++) addBox({ w: 0.55, h: 0.05, d: 0.05, x, y: i * 0.65, z: z - 1.35, mat: ladMat, collide: false, solid: false })
}

/* ============ 地图：荒漠小镇 ============ */
function buildTown() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.w + 70, ARENA.d + 70), L('ground', 44, 38, { color: 0xd8b88a, roughness: 1 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.userData.solid = true
  worldAdd(ground)

  buildPerimeterWalls({ h: 3.0, t: 0.5, wallColor: 0xe0c59a, capColor: 0xc9a877, pillarColor: 0xd8bd94, baseColor: 0x7a664a, pillarStep: 8 })

  // 远景剪影
  const farMat = new THREE.MeshStandardMaterial({ color: 0xb39b7c, roughness: 1 })
  const farMat2 = new THREE.MeshStandardMaterial({ color: 0x9a866c, roughness: 1 })
  const far = [[-6, -50, 40, 10, 10, farMat], [46, -30, 20, 8, 14, farMat2], [-52, 10, 10, 9, 34, farMat2], [40, 36, 26, 7, 10, farMat], [0, 48, 44, 6, 9, farMat]]
  for (const [x, z, w, h, d, mat] of far) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, h / 2, z); m.castShadow = false; m.receiveShadow = false; worldAdd(m)
  }

  // 土坯房两栋 + 土塔两座
  buildHut(-12, -8, 9, 7, 3.1, { wallColor: 0xe2c79a, roofColor: 0x9c7a52, door: 's' })
  buildHut(12, 9, 9, 7, 3.1, { wallColor: 0xd9bd90, roofColor: 0x8f6f4b, door: 'n' })
  buildAdobeTower(-27, 13, 6.2)
  buildAdobeTower(26, -13, 6.2)
  // 集市摊位
  buildStall(-5, 5, 0xc25b3a)
  buildStall(5, -5, 0x3f6b8a)

  // 残墙
  buildBrick(-18, 4, 6, 'x', 1.8)
  buildBrick(18, -4, 6, 'x', 1.8)
  buildBrick(-2, -14, 6, 'z', 2.2)
  buildBrick(2, 14, 6, 'z', 2.2)
  buildBrick(-28, -12, 5, 'z', 1.9)
  buildBrick(28, 12, 5, 'z', 1.9)
  // 路障
  buildBarrier(-8, -12, 'x'); buildBarrier(8, 12, 'x')
  buildBarrier(-16, 15, 'x'); buildBarrier(16, -15, 'x')
  buildBarrier(-30, 2, 'z'); buildBarrier(30, -2, 'z')
  buildBarrier(0, 8, 'x'); buildBarrier(0, -8, 'x')
  // 沙袋
  buildSandbags(-13, -2, 'x', 2.8, 1); buildSandbags(13, 2, 'x', 2.8, 1)
  buildSandbags(-22, 7, 'z', 2.8, 2); buildSandbags(22, -7, 'z', 2.8, 2)
  buildSandbags(9, -10, 'x', 3.0, 1); buildSandbags(-9, 10, 'x', 3.0, 1)
  // 木箱
  buildCrate(-20, -4, 1.2, 0); buildCrate(-20, -4, 1.2, 1.2)
  buildCrate(20, 4, 1.2, 0); buildCrate(20, 4, 1.2, 1.2)
  buildCrate(-6, -13, 1.4, 0); buildCrate(6, 13, 1.4, 0)
  buildCrate(-15, 14, 1.2, 0); buildCrate(15, -14, 1.2, 0)
  // 油桶
  for (const [bx, bz, ck] of [[-24, 15, 'red'], [-24.7, 15.5, 'gray'], [24, -15, 'red'], [24.7, -15.5, 'gray'], [-9, -18, 'blue'], [9, 18, 'blue']]) buildBarrel(bx, bz, ck)
  // 路灯
  for (const [lx, lz] of [[-30, -19], [30, -19], [-30, 19], [30, 19]]) buildLamp(lx, lz)
  // 门口警示
  addGroundDecal(TEX.hazard.image, 2.0, 0.6, -12, -4.3)
  addGroundDecal(TEX.hazard.image, 2.0, 0.6, 12, 5.3)
}

/* ============ 地图：雪地哨所 ============ */
function buildSnowOutpost() {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.w + 70, ARENA.d + 70), new THREE.MeshStandardMaterial({ map: tex('snow', 30, 24), roughness: 0.92, metalness: 0 }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.userData.solid = true
  worldAdd(ground)

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.9, metalness: 0 })
  const snowCap = (x, z, w, d, y) => addBox({ w, h: 0.08, d, x, y, z, mat: snowMat, collide: false, solid: false, cast: false })

  buildPerimeterWalls({ h: 3.2, t: 0.48, wallColor: 0xc3cdd7, capColor: 0xdbe3ea, pillarColor: 0xb9c3cd, baseColor: 0x6f7a85, pillarStep: 9, snowCap: true })

  // 远景
  const farMat = new THREE.MeshStandardMaterial({ color: 0xaab7c4, roughness: 1 })
  const farMat2 = new THREE.MeshStandardMaterial({ color: 0x93a1af, roughness: 1 })
  const far = [[0, -56, 60, 14, 12, farMat], [52, -30, 22, 10, 14, farMat2], [-54, 6, 10, 12, 40, farMat2], [46, 40, 30, 9, 10, farMat], [-40, 46, 18, 8, 10, farMat2]]
  for (const [x, z, w, h, d, mat] of far) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, h / 2, z); m.castShadow = false; m.receiveShadow = false; worldAdd(m)
  }

  // 两座营房
  buildHut(-12, -8, 9, 7, 3.1, { wallColor: 0xc0ccd6, roofColor: 0x9aa7b3, door: 's' })
  buildHut(12, 9, 9, 7, 3.1, { wallColor: 0xb7c4cf, roofColor: 0x8f9caa, door: 'n' })
  snowCap(-12, -8, 9.7, 7.7, 3.33)
  snowCap(12, 9, 9.7, 7.7, 3.33)

  // 集装箱 + 雪顶
  const conts = [[-16, -17, 6, 'x', 'blue'], [16, 17, 6, 'x', 'red'], [-28, 5, 6, 'z', 'gray'], [28, -5, 6, 'z', 'green'], [0, -17, 6, 'x', 'gray']]
  for (const [cx, cz, len, ax, ck] of conts) {
    buildContainer(cx, cz, len, ax, ck)
    if (ax === 'x') snowCap(cx, cz, len + 0.1, 2.5, 2.65)
    else snowCap(cx, cz, 2.5, len + 0.1, 2.65)
  }
  // 瞭望塔
  buildWatchtower(-26, 13, 5.4)
  buildWatchtower(26, -13, 5.4)

  // 残墙（带雪）
  buildBrick(-18, 4, 6, 'x', 1.8)
  buildBrick(18, -4, 6, 'x', 1.8)
  buildBrick(-2, -14, 6, 'z', 2.2)
  buildBrick(2, 14, 6, 'z', 2.2)
  snowCap(-18, 4, 6.2, 0.6, 1.92); snowCap(18, -4, 6.2, 0.6, 1.92)
  snowCap(-2, -14, 0.6, 6.2, 2.32); snowCap(2, 14, 0.6, 6.2, 2.32)

  // 路障 / 沙袋
  buildBarrier(-8, -12, 'x'); buildBarrier(8, 12, 'x')
  buildBarrier(-16, 15, 'x'); buildBarrier(16, -15, 'x')
  buildBarrier(-30, 2, 'z'); buildBarrier(30, -2, 'z')
  buildBarrier(0, 8, 'x'); buildBarrier(0, -8, 'x')
  buildSandbags(-13, -2, 'x', 2.8, 1); buildSandbags(13, 2, 'x', 2.8, 1)
  buildSandbags(-21, 2, 'z', 2.8, 2); buildSandbags(21, -2, 'z', 2.8, 2)
  buildSandbags(9, -10, 'x', 3.0, 1); buildSandbags(-9, 10, 'x', 3.0, 1)

  // 木箱（带雪顶）
  buildCrate(-20, -4, 1.2, 0); snowCap(-20, -4, 1.3, 1.3, 1.26)
  buildCrate(-20, -4, 1.2, 1.2); snowCap(-20, -4, 1.3, 1.3, 2.46)
  buildCrate(20, 4, 1.2, 0); snowCap(20, 4, 1.3, 1.3, 1.26)
  buildCrate(-6, -13, 1.4, 0); snowCap(-6, -13, 1.5, 1.5, 1.46)
  buildCrate(6, 13, 1.4, 0); snowCap(6, 13, 1.5, 1.5, 1.46)
  buildCrate(-15, 14, 1.2, 0); buildCrate(15, -14, 1.2, 0)

  for (const [bx, bz, ck] of [[-24, 15, 'red'], [-24.7, 15.5, 'gray'], [24, -15, 'red'], [24.7, -15.5, 'gray'], [-9, -18, 'blue'], [9, 18, 'blue']]) buildBarrel(bx, bz, ck)
  for (const [lx, lz] of [[-30, -19], [30, -19], [-30, 19], [30, 19]]) buildLamp(lx, lz)
  addGroundDecal(TEX.hazard.image, 2.0, 0.6, -12, -4.3)
  addGroundDecal(TEX.hazard.image, 2.0, 0.6, 12, 5.3)
}

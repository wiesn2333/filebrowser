<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import LoadingSpinner from './LoadingSpinner.vue'
import { fetchResource, getItemViewUrl, getRawViewUrl } from '../api/client.js'

const props = defineProps({
  url: { type: String, required: true },
  name: { type: String, default: '' },
  item: { type: Object, default: null },
})

const { t } = useI18n()
const containerEl = ref(null)
const loading = ref(true)
const error = ref('')
const autoRotate = ref(false)
let disposed = false
let renderer = null
let scene = null
let camera = null
let controls = null
let animationId = 0
let resizeObserver = null
let mixer = null
let clock = null
let initialCamera = null
let initialTarget = null
let pendingAnimations = []
let parentItems = []

function extension() {
  const name = String(props.name || '')
  const index = name.lastIndexOf('.')
  return index === -1 ? '' : name.slice(index + 1).toLowerCase()
}

function parentDir(path) {
  const clean = String(path || '').replace(/\/+$/, '')
  const index = clean.lastIndexOf('/')
  return index <= 0 ? '' : clean.slice(0, index)
}

function resolveAssetPath(url, modelPath) {
  if (!url || url.startsWith('blob:') || url.startsWith('data:') || /^https?:\/\//i.test(url)) {
    if (/\/api\/resources\/(view|download)\?/i.test(url)) {
      try {
        const parsed = new URL(url, window.location.origin)
        const file = parsed.searchParams.get('file')
        if (file) return file.startsWith('/') ? file : `/${file}`
      } catch { /* ignore */ }
    }
    return null
  }
  let clean = url.split(/[?#]/)[0]
  try { clean = decodeURIComponent(clean) } catch { /* ignore */ }
  if (/\/api\/resources\//i.test(clean)) {
    const marker = clean.indexOf('/api/resources/')
    clean = clean.slice(marker + '/api/resources/'.length)
    const query = url.split('?')[1]
    if (query) {
      try {
        const file = new URLSearchParams(query).get('file')
        if (file) return file.startsWith('/') ? file : `/${file}`
      } catch { /* ignore */ }
    }
  }
  clean = clean.replace(/\\/g, '/')
  const isDrive = /^[a-zA-Z]:/.test(clean)
  if (isDrive) clean = clean.replace(/^[a-zA-Z]:/, '')
  const rootRelative = clean.startsWith('/') && !isDrive
  let ref = clean.replace(/^\/+/, '')
  if (!ref) return null
  const filename = ref.split('/').filter(Boolean).pop()
  const dir = parentDir(modelPath)
  const isBuffer = /\.bin$/i.test(filename)
  if (isDrive || (!ref.includes('/') && !isBuffer)) {
    const sibling = parentItems.find((entry) => !entry.isDir && String(entry.name || '').toLowerCase() === filename.toLowerCase())
    if (sibling) return `${dir}/${sibling.name}`.replace(/\/+/g, '/')
    const texturesDir = parentItems.find((entry) => entry.isDir && String(entry.name || '').toLowerCase() === 'textures')
    if (texturesDir && !isBuffer) return `${dir}/${texturesDir.name}/${filename}`.replace(/\/+/g, '/')
    return `${dir}/${filename}`.replace(/\/+/g, '/')
  }
  if (!ref.includes('/')) return `${dir}/${ref}`.replace(/\/+/g, '/')
  const baseParts = (rootRelative ? '' : dir).split('/').filter(Boolean)
  for (const part of ref.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') baseParts.pop()
    else baseParts.push(part)
  }
  return `/${baseParts.join('/')}`
}

function createLoadingManager(THREE) {
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((url) => {
    const modelPath = props.item?.path || ''
    const resolved = resolveAssetPath(url, modelPath)
    if (!resolved || !props.item?.source) return url
    return props.item.viewToken
      ? getRawViewUrl(props.item.source, resolved, props.item.viewToken)
      : getItemViewUrl({ source: props.item.source, path: resolved })
  })
  return manager
}

function disposeObject(root) {
  root?.traverse?.((object) => {
    if (object.geometry) object.geometry.dispose?.()
    const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : []
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && value.isTexture) value.dispose?.()
      }
      material.dispose?.()
    }
  })
}

function frameModel(THREE, model) {
  const box = new THREE.Box3().setFromObject(model)
  if (box.isEmpty()) return
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  model.position.sub(center)
  const maxDim = Math.max(size.x, size.y, size.z) || 1
  const distance = maxDim * 1.8
  camera.position.set(distance * 0.75, distance * 0.55, distance)
  camera.near = Math.max(distance / 1000, 0.001)
  camera.far = distance * 100
  camera.updateProjectionMatrix()
  controls.target.set(0, 0, 0)
  controls.update()
  initialCamera = camera.position.clone()
  initialTarget = controls.target.clone()
}

function resetView() {
  if (!camera || !controls || !initialCamera) return
  camera.position.copy(initialCamera)
  controls.target.copy(initialTarget)
  controls.update()
}

function toggleAutoRotate() {
  autoRotate.value = !autoRotate.value
  if (controls) {
    controls.autoRotate = autoRotate.value
    controls.autoRotateSpeed = 1.5
  }
}

onMounted(async () => {
  try {
    if (props.item?.source && props.item?.path) {
      try {
        const listing = await fetchResource(props.item.source, parentDir(props.item.path) || '/')
        parentItems = Array.isArray(listing?.items) ? listing.items : []
      } catch { parentItems = [] }
    }
    const THREE = await import('three')
    const manager = createLoadingManager(THREE)
    const [{ OrbitControls }, loaders] = await Promise.all([
      import('three/addons/controls/OrbitControls.js'),
      (async () => {
        const ext = extension()
        if (['gltf', 'glb'].includes(ext)) {
          const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
          return { loader: new GLTFLoader(manager), kind: 'gltf' }
        }
        if (ext === 'obj') {
          const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js')
          return { loader: new OBJLoader(manager), kind: 'scene' }
        }
        if (ext === 'fbx') {
          const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
          return { loader: new FBXLoader(manager), kind: 'scene' }
        }
        if (ext === 'stl') {
          const { STLLoader } = await import('three/addons/loaders/STLLoader.js')
          return { loader: new STLLoader(), kind: 'geometry' }
        }
        if (ext === 'ply') {
          const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js')
          return { loader: new PLYLoader(), kind: 'geometry' }
        }
        if (ext === 'dae') {
          const { ColladaLoader } = await import('three/addons/loaders/ColladaLoader.js')
          return { loader: new ColladaLoader(manager), kind: 'collada' }
        }
        if (ext === '3mf') {
          const { ThreeMFLoader } = await import('three/addons/loaders/3MFLoader.js')
          return { loader: new ThreeMFLoader(manager), kind: 'scene' }
        }
        if (ext === '3ds') {
          const { TDSLoader } = await import('three/addons/loaders/TDSLoader.js')
          return { loader: new TDSLoader(manager), kind: 'scene' }
        }
        if (ext === 'amf') {
          const { AMFLoader } = await import('three/addons/loaders/AMFLoader.js')
          return { loader: new AMFLoader(manager), kind: 'scene' }
        }
        if (['vrml', 'wrl'].includes(ext)) {
          const { VRMLLoader } = await import('three/addons/loaders/VRMLLoader.js')
          return { loader: new VRMLLoader(manager), kind: 'scene' }
        }
        if (['vtk', 'vtp'].includes(ext)) {
          const { VTKLoader } = await import('three/addons/loaders/VTKLoader.js')
          return { loader: new VTKLoader(), kind: 'geometry' }
        }
        if (ext === 'pcd') {
          const { PCDLoader } = await import('three/addons/loaders/PCDLoader.js')
          return { loader: new PCDLoader(), kind: 'points' }
        }
        if (ext === 'xyz') {
          const { XYZLoader } = await import('three/addons/loaders/XYZLoader.js')
          return { loader: new XYZLoader(), kind: 'points' }
        }
        if (['usdz'].includes(ext)) {
          const { USDZLoader } = await import('three/addons/loaders/USDZLoader.js')
          return { loader: new USDZLoader(), kind: 'scene' }
        }
        if (['usd', 'usda', 'usdc'].includes(ext)) {
          const { USDLoader } = await import('three/addons/loaders/USDLoader.js')
          return { loader: new USDLoader(), kind: 'scene' }
        }
        if (ext === 'kmz') {
          const { KMZLoader } = await import('three/addons/loaders/KMZLoader.js')
          return { loader: new KMZLoader(manager), kind: 'scene' }
        }
        if (ext === 'vox') {
          const { VOXLoader } = await import('three/addons/loaders/VOXLoader.js')
          return { loader: new VOXLoader(), kind: 'vox' }
        }
        throw new Error(`Unsupported 3D format: .${ext}`)
      })(),
    ])
    if (disposed) return

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    containerEl.value.appendChild(renderer.domElement)

    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000)
    scene.add(new THREE.AmbientLight(0xffffff, 1.5))
    const light = new THREE.DirectionalLight(0xffffff, 2.2)
    light.position.set(4, 6, 5)
    scene.add(light)
    const fill = new THREE.DirectionalLight(0xffffff, 0.8)
    fill.position.set(-4, -2, -3)
    scene.add(fill)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.autoRotate = false

    const resize = () => {
      if (!containerEl.value || !renderer || !camera) return
      const width = Math.max(containerEl.value.clientWidth, 1)
      const height = Math.max(containerEl.value.clientHeight, 1)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    resize()
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(containerEl.value)

    const model = await new Promise((resolve, reject) => {
      loaders.loader.load(
        props.url,
        (result) => {
          if (loaders.kind === 'gltf') {
            pendingAnimations = Array.isArray(result.animations) ? result.animations : []
            resolve(result.scene)
          } else if (loaders.kind === 'collada') {
            pendingAnimations = Array.isArray(result.animations) ? result.animations : []
            resolve(result.scene)
          }
          else if (loaders.kind === 'geometry') {
            const geometry = result
            if (geometry.hasColors) geometry.setAttribute('color', geometry.getAttribute('color'))
            const material = new THREE.MeshStandardMaterial({
              color: geometry.hasColors ? 0xffffff : 0x8aa0b8,
              vertexColors: Boolean(geometry.hasColors),
              roughness: 0.7,
              metalness: 0.1,
              side: THREE.DoubleSide,
            })
            resolve(new THREE.Mesh(geometry, material))
          } else if (loaders.kind === 'points') {
            const material = new THREE.PointsMaterial({ color: 0x8aa0b8, size: 0.02, sizeAttenuation: true })
            resolve(new THREE.Points(result.geometry || result, material))
          } else if (loaders.kind === 'vox') {
            const group = new THREE.Group()
            for (const chunk of result || []) {
              const geometry = new THREE.BoxGeometry(1, 1, 1)
              const material = new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 0.8 })
              const mesh = new THREE.Mesh(geometry, material)
              mesh.position.set(chunk.position?.x || 0, chunk.position?.y || 0, chunk.position?.z || 0)
              group.add(mesh)
            }
            resolve(group)
          } else {
            pendingAnimations = Array.isArray(result.animations) ? result.animations : []
            resolve(result.scene || result)
          }
        },
        undefined,
        (err) => reject(err instanceof Error ? err : new Error(String(err?.message || err || 'Load failed'))),
      )
    })
    if (disposed) return
    if (!model) throw new Error(t('threejs.failedToLoad'))

    scene.add(model)
    frameModel(THREE, model)
    if (pendingAnimations.length) {
      mixer = new THREE.AnimationMixer(model)
      for (const clip of pendingAnimations) {
        try { mixer.clipAction(clip).play() } catch { /* ignore incompatible clips */ }
      }
    }
    clock = new THREE.Clock()
    const animate = () => {
      if (disposed) return
      animationId = requestAnimationFrame(animate)
      const delta = clock.getDelta()
      mixer?.update(delta)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()
    loading.value = false
  } catch (err) {
    if (!disposed) {
      loading.value = false
      error.value = err?.message || t('threejs.failedToLoad')
    }
  }
})

onBeforeUnmount(() => {
  disposed = true
  cancelAnimationFrame(animationId)
  resizeObserver?.disconnect()
  resizeObserver = null
  controls?.dispose?.()
  if (scene) disposeObject(scene)
  if (renderer) {
    renderer.dispose?.()
    renderer.domElement?.remove?.()
  }
  controls = null
  renderer = null
  scene = null
  camera = null
  mixer = null
})
</script>

<template>
  <div class="three-viewer">
    <div ref="containerEl" class="three-viewer-stage"></div>
    <div v-if="loading" class="three-viewer-state">
      <LoadingSpinner size="small" />
      <span>{{ t('ui.loadingContent') }}</span>
    </div>
    <div v-else-if="error" class="three-viewer-state error">{{ error }}</div>
    <div v-if="!loading && !error" class="three-viewer-toolbar" role="toolbar">
      <button type="button" class="btn flat" @click="resetView">
        <AppIcon name="view-refresh" :size="14" />
        {{ t('general.reset') }}
      </button>
      <button
        type="button"
        class="btn flat"
        :class="{ suggested: autoRotate }"
        :aria-pressed="autoRotate"
        @click="toggleAutoRotate"
      >
        <AppIcon name="media-playlist-repeat" :size="14" />
        {{ t('threejs.autoRotate') }}
      </button>
    </div>
  </div>
</template>

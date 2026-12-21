import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { apiFetchBlob } from '../../api/client'
import { getItemTexturePath } from '../../api/items'

interface TextureState {
  itemId: string
  texture: THREE.Texture | null
}

export function useItemTexture(itemId: string): THREE.Texture | null {
  const [state, setState] = useState<TextureState>({
    itemId,
    texture: null,
  })

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | null = null
    let createdTexture: THREE.Texture | null = null

    apiFetchBlob(getItemTexturePath(itemId), controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) {
          return
        }
        objectUrl = URL.createObjectURL(blob)
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => {
          if (controller.signal.aborted) {
            return
          }
          const texture = new THREE.Texture(image)
          texture.colorSpace = THREE.SRGBColorSpace
          texture.wrapS = THREE.ClampToEdgeWrapping
          texture.wrapT = THREE.ClampToEdgeWrapping
          texture.repeat.set(2.4, 0.78)
          texture.offset.set(-0.7, 0.11)
          texture.needsUpdate = true
          createdTexture = texture
          setState({ itemId, texture })
        }
        image.src = objectUrl
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ itemId, texture: null })
        }
      })

    return () => {
      controller.abort()
      if (createdTexture) {
        createdTexture.dispose()
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [itemId])

  return state.itemId === itemId ? state.texture : null
}

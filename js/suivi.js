// Suivi des déplacements dans la pièce avec le moteur 8th Wall (Niantic Spatial).
// 8th Wall Engine © 2026 Niantic Spatial, Inc. Utilisé sous l'« XR Engine License Agreement »
// (https://github.com/8thwall/engine/blob/main/LICENSE), fourni « tel quel », sans garantie.
// Le moteur est chargé tel quel depuis le CDN jsDelivr, uniquement quand on lance la réalité augmentée.

const XR_JS = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1/dist/xr.js';

function chargerScript(src) {
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.dataset.preloadChunks = 'slam';
    s.onload = ok;
    s.onerror = () => ko(new Error('téléchargement impossible'));
    document.head.appendChild(s);
  });
}

async function chargerMoteur(delai) {
  if (window.XR8) return window.XR8;
  await chargerScript(XR_JS);
  if (!window.XR8) {
    await new Promise((ok, ko) => {
      window.addEventListener('xrloaded', ok, { once: true });
      setTimeout(() => ko(new Error('moteur non chargé')), delai);
    });
  }
  return window.XR8;
}

// Le suivi n'a de sens que sur un téléphone ou une tablette.
// Pas dans une page intégrée (comme l'aperçu dans Claude) : la caméra y est bloquée.
export function suiviPossible() {
  let integree = true;
  try { integree = window.self !== window.top; } catch (e) { integree = true; }
  return !integree && matchMedia('(pointer: coarse)').matches && !!navigator.mediaDevices?.getUserMedia;
}

// Démarre la caméra et le suivi. Renvoie { XR8, scene, camera, renderer } une fois prêt.
// statut(texte) reçoit l'état du suivi : 'NORMAL' quand il voit bien la pièce, 'LIMITED' sinon.
export async function demarrerSuivi({ THREE, canvas, hauteur, delai = 25000, statut }) {
  window.THREE = THREE; // le module Three.js du moteur en a besoin
  const XR8 = await chargerMoteur(delai);
  return new Promise((ok, ko) => {
    let fini = false;
    const echec = e => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      arreterSuivi(XR8);
      ko(e instanceof Error ? e : new Error(String(e && (e.message || e.status) || e)));
    };
    const minuteur = setTimeout(() => echec(new Error('délai dépassé')), delai);
    try {
      XR8.XrController.configure({ scale: 'responsive', disableWorldTracking: false });
      XR8.addCameraPipelineModules([
        XR8.GlTextureRenderer.pipelineModule(), // dessine l'image de la caméra
        XR8.Threejs.pipelineModule(),           // crée la scène Three.js et déplace la caméra
        XR8.XrController.pipelineModule(),      // suivi des déplacements (SLAM)
        {
          name: 'chasse-aux-spectres',
          onStart: () => {
            const xr = XR8.Threejs.xrScene();
            // Point de départ : le joueur debout, les yeux à « hauteur » au-dessus du sol (y = 0).
            xr.camera.position.set(0, hauteur, 0);
            xr.camera.quaternion.set(0, 0, 0, 1);
            XR8.XrController.updateCameraProjectionMatrix({ origin: xr.camera.position, facing: xr.camera.quaternion });
            if (fini) return;
            fini = true;
            clearTimeout(minuteur);
            ok({ XR8, ...xr });
          },
          onUpdate: ({ processCpuResult }) => {
            const r = processCpuResult && processCpuResult.reality;
            if (r && r.trackingStatus) statut?.(r.trackingStatus);
          },
          onCameraStatusChange: ({ status }) => {
            if (status === 'failed') echec(new Error('caméra refusée'));
          },
          onException: e => echec(e)
        }
      ]);
      XR8.run({ canvas, allowedDevices: XR8.XrConfig.device().MOBILE_AND_HEADSETS });
    } catch (e) {
      echec(e);
    }
  });
}

export function arreterSuivi(XR8 = window.XR8) {
  if (!XR8) return;
  try { XR8.stop(); } catch (e) { /* rien */ }
  try { XR8.clearCameraPipelineModules(); } catch (e) { /* rien */ }
}

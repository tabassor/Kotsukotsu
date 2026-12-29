// Rien ici n'est secret : l'accès aux données reste protégé par les comptes Google et le partage du dossier Drive.
export const CONFIG = {
  version: 1, // doit suivre « kotsukotsu-shell-vN » dans sw.js
  // ID client OAuth « Tabi web » (même origine https://tabassor.github.io) : l'écran Google affiche donc « Tabi ».
  clientId: '893519171813-v1pocjj1q8jk9jaha2nhln62916nam0b.apps.googleusercontent.com',
  // Dossier Drive « Kotsukotsu - économies des filles », sous-dossier data/.
  dataFolderId: '1rW7Ko4XN2Y3pnjpLqdQkQVsAj40O5JFm',
  // Accès Drive complet : nécessaire pour voir les mouvements saisis par l'autre parent et par Claude.
  scope: 'https://www.googleapis.com/auth/drive',
  syncEveryMs: 45000,
};

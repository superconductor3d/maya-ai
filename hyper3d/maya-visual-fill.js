/* Recreated: merge/maya-visual-fill.js
   AI visual generator mapped around the Hyper3D model: generated
   frames guided by jaw, viseme, gaze, blink, head sway, smile,
   brow, cheek and breath fill gaps/mistakes while speaking.
   Animations are the main guide for natural expressions. */
window.Hyper3D = window.Hyper3D || {};
Hyper3D.VisualFill = (function () {
  function promptFor(face, base) {
    var b = face || {};
    return (base || 'photorealistic Black woman mid 30s long black hair pearl earrings tan blazer cream top') +
      ', Hyper3D mapped face, jaw ' + (b.jaw||0).toFixed(2) +
      ', viseme ' + (b.viseme||0) +
      ', gaze ' + (b.gazeX||0).toFixed(2) + ',' + (b.gazeY||0).toFixed(2) +
      ', blink ' + (b.blink||0) +
      ', head sway ' + (b.headSway||0).toFixed(3) +
      ', mouth ' + (b.jaw > .55 ? 'open' : 'slightly open') +
      ', expression smile ' + (b.smile||0).toFixed(2) +
      ' brow ' + (b.brow||0).toFixed(2) + ' cheek ' + (b.cheek||0).toFixed(2) +
      ' breath ' + (b.breath||0).toFixed(2) +
      ', natural facial expression automation, correct face anatomy, studio portrait';
  }
  function fill(face, imgEl, base) {
    var prompt = promptFor(face, base);
    var src = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(prompt) +
      '?width=1080&height=1350&seed=' + Date.now() + '&nologo=true';
    return new Promise(function (resolve, reject) {
      var img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = function () { if (imgEl) { imgEl.src = src; imgEl.style.display='block'; } resolve(src); };
      img.onerror = reject;
      img.src = src;
    });
  }
  return { fill:fill, promptFor:promptFor };
})();

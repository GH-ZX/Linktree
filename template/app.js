// Contact page: copy, save and share. No libraries.
(function () {
  "use strict";

  // The page is Arabic only; these are the few words the script shows.
  var WORDS = {
    title: document.body.getAttribute("data-title") || document.title,
    copy: "نسخ الرقم",
    copied: "تم النسخ",
    copiedToast: "تم نسخ رقم الحساب",
    saved: "تم حفظ الرمز",
    linkCopied: "تم نسخ رابط الصفحة",
    failed: "تعذّر ذلك، حاول مرة أخرى"
  };
  var t = function (key) { return WORDS[key] || ""; };


  /* ---------- Toast ---------- */

  var toast = document.getElementById("toast");
  function say(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("is-on");
    window.clearTimeout(say.timer);
    say.timer = window.setTimeout(function () { toast.classList.remove("is-on"); }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(area);
      ok ? resolve() : reject();
    });
  }

  /* ---------- Copy the account number ---------- */

  var copyBtn = document.getElementById("copy");
  var accountEl = document.getElementById("account");
  var account = accountEl ? accountEl.getAttribute("data-value") : "";
  if (copyBtn) copyBtn.addEventListener("click", function () {
    copyText(account).then(function () {
      var label = copyBtn.querySelector("span");
      copyBtn.classList.add("is-done");
      label.textContent = t("copied");
      say(t("copiedToast"));
      window.clearTimeout(copyBtn.timer);
      copyBtn.timer = window.setTimeout(function () {
        copyBtn.classList.remove("is-done");
        label.textContent = t("copy");
      }, 2200);
    }, function () { say(t("failed")); });
  });

  /* ---------- Save the code as a picture ----------
     A ready PNG on white, so the ShamCash app can pick it from the gallery.
     On a phone it opens the share sheet (Save Image); elsewhere it downloads. */

  var saveBtn = document.getElementById("save");
  if (saveBtn) saveBtn.addEventListener("click", function () {
    saveBtn.disabled = true;
    fetch(saveBtn.getAttribute("data-src"))
      .then(function (res) { if (!res.ok) throw new Error(); return res.blob(); })
      .then(function (blob) {
        var file = new File([blob], (document.body.getAttribute("data-file") || "ShamCash") + "-ShamCash.png", { type: "image/png" });
        var touch = window.matchMedia("(pointer: coarse)").matches;
        if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file] }).catch(function (err) {
            if (err && err.name === "AbortError") return;
            download(blob, file.name);
          });
        }
        download(blob, file.name);
        say(t("saved"));
      })
      .catch(function () { say(t("failed")); })
      .then(function () { saveBtn.disabled = false; });
  });

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ---------- Share the page ---------- */

  var shareBtn = document.getElementById("share");
  if (shareBtn) shareBtn.addEventListener("click", function () {
    var url = location.origin + location.pathname;
    if (navigator.share) {
      navigator.share({ title: t("title"), url: url }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyText(url).then(function () { say(t("linkCopied")); });
      });
      return;
    }
    copyText(url).then(function () { say(t("linkCopied")); }, function () { say(t("failed")); });
  });

})();

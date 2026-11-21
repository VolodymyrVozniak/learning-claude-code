/*
 * Light/dark theme switch for the Claude Code course.
 * Load it in <head> WITHOUT defer so the theme is applied before first paint (no flash):
 *   <script src="../assets/theme.js"></script>
 * Choice is saved in localStorage ("cc-course-theme"); with no saved choice, follows the OS setting.
 */
(function () {
  var KEY = "cc-course-theme";
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function current() {
    return saved() || (media && media.matches ? "dark" : "light");
  }
  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var btn = document.querySelector(".theme-toggle");
    if (btn) {
      var next = theme === "dark" ? "light" : "dark";
      btn.innerHTML = '<span class="icon">' + (theme === "dark" ? "☀" : "☾") + "</span>" +
        (next === "dark" ? "Dark" : "Light");
      btn.setAttribute("aria-label", "Switch to " + next + " mode");
      btn.title = "Switch to " + next + " mode";
    }
  }

  apply(current());

  if (media && media.addEventListener) {
    media.addEventListener("change", function () { if (!saved()) apply(current()); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-toggle";
    document.body.appendChild(btn);
    apply(current());
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      apply(next);
    });
  });
})();

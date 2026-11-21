/*
 * Interactive components for the Claude Code course. No dependencies.
 *
 * 1) Multiple choice
 *   <div class="quiz" data-answer="B">
 *     <p class="q">Question?</p>
 *     <ol class="options"><li>…</li><li>…</li><li>…</li><li>…</li></ol>
 *     <div class="explain">Why B is right and the others aren't.</div>
 *   </div>
 *
 * 2) Free recall (retrieval practice)
 *   <div class="recall">
 *     <p class="prompt">From memory: …</p>
 *     <div class="answer">Model answer…</div>
 *   </div>
 *
 * 3) Classify (match each scenario to a bucket)
 *   <div class="classify" data-options="Skill|Hook|Rule|Subagent">
 *     <p class="prompt">Pick the right tool for each scenario.</p>
 *     <ul>
 *       <li data-answer="Hook">Scenario text<span class="why">Explanation</span></li>
 *     </ul>
 *   </div>
 */
(function () {
  const LETTERS = "ABCDEFGH";
  let total = 0, correct = 0, answered = 0;
  let board;

  function updateBoard() {
    if (!board) return;
    board.textContent = `${correct} / ${total} correct` + (answered < total ? ` · ${total - answered} left` : " · done");
  }

  function initQuiz(el, idx) {
    total++;
    const answer = el.dataset.answer.trim().toUpperCase();
    const q = el.querySelector(".q");
    if (q) {
      const n = document.createElement("span");
      n.className = "qnum";
      n.textContent = `QUESTION ${idx + 1}`;
      q.prepend(n);
    }
    const explain = el.querySelector(".explain");
    const items = [...el.querySelectorAll("ol.options > li")];
    const buttons = items.map((li, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "opt";
      b.innerHTML = `<span class="letter">${LETTERS[i]}</span>${li.innerHTML}`;
      li.innerHTML = "";
      li.appendChild(b);
      return b;
    });
    buttons.forEach((b, i) => {
      b.addEventListener("click", () => {
        const ok = LETTERS[i] === answer;
        buttons.forEach((x, j) => {
          x.disabled = true;
          if (LETTERS[j] === answer) x.classList.add("correct");
        });
        if (!ok) b.classList.add("wrong");
        answered++;
        if (ok) correct++;
        if (explain) {
          const v = document.createElement("span");
          v.className = "verdict " + (ok ? "ok" : "bad");
          v.textContent = ok ? "Correct." : `Not quite — the answer is ${answer}.`;
          explain.prepend(v);
          explain.classList.add("show");
        }
        updateBoard();
      });
    });
  }

  function initRecall(el) {
    const answer = el.querySelector(".answer");
    const ta = document.createElement("textarea");
    ta.placeholder = "Type your answer from memory before revealing…";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Reveal model answer";
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.textContent = "Struggling to recall is the point: effortful retrieval is what makes it stick.";
    el.insertBefore(ta, answer);
    el.insertBefore(btn, answer);
    el.insertBefore(hint, answer);
    btn.addEventListener("click", () => {
      answer.classList.toggle("show");
      btn.textContent = answer.classList.contains("show") ? "Hide model answer" : "Reveal model answer";
    });
  }

  function initClassify(el) {
    const opts = el.dataset.options.split("|").map((s) => s.trim());
    const items = [...el.querySelectorAll("li")];
    items.forEach((li) => {
      const why = li.querySelector(".why");
      const text = document.createElement("span");
      [...li.childNodes].forEach((n) => { if (n !== why) text.appendChild(n); });
      const sel = document.createElement("select");
      sel.innerHTML = `<option value="">— choose —</option>` + opts.map((o) => `<option>${o}</option>`).join("");
      li.innerHTML = "";
      li.append(text, sel);
      if (why) li.appendChild(why);
    });
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "check";
    btn.textContent = "Check answers";
    const result = document.createElement("span");
    result.className = "result";
    el.append(btn, result);
    btn.addEventListener("click", () => {
      let ok = 0;
      items.forEach((li) => {
        const sel = li.querySelector("select");
        const right = sel.value === li.dataset.answer;
        li.classList.toggle("correct", right);
        li.classList.toggle("wrong", !right);
        if (!right) sel.title = `Answer: ${li.dataset.answer}`;
        if (right) ok++;
      });
      el.classList.add("checked");
      result.textContent = `${ok} / ${items.length}`;
      items.forEach((li) => {
        const why = li.querySelector(".why");
        if (why && !why.dataset.prefixed) {
          why.dataset.prefixed = "1";
          why.innerHTML = `<strong>${li.dataset.answer}:</strong> ` + why.innerHTML;
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const quizzes = document.querySelectorAll(".quiz");
    quizzes.forEach(initQuiz);
    document.querySelectorAll(".recall").forEach(initRecall);
    document.querySelectorAll(".classify").forEach(initClassify);
    if (quizzes.length) {
      board = document.createElement("div");
      board.className = "scoreboard";
      document.body.appendChild(board);
      updateBoard();
    }
  });
})();

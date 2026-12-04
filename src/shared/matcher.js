// Blocked-word matching. No browser APIs here, so it can be unit tested.
(function (root) {
  const MQ = (root.MQ = root.MQ || {});

  // Makes "𝐀𝐒𝐌𝐑", "Asmr", "A.S.M.R" and "A S M R" all read as "asmr".
  MQ.normalize = (text) =>
    String(text || "")
      .normalize("NFKD")
      .replace(/[̀-ͯ​-‏⁠﻿­]/g, "") // accents, invisible characters
      .normalize("NFC")
      .toLowerCase()
      .replace(/(?<![\p{L}\p{M}\p{N}])(?:[a-z][ .\-_*|]){2,}[a-z](?![\p{L}\p{M}\p{N}])/gu, (run) =>
        run.replace(/[^a-z]/g, "")
      )
      .replace(/\s+/g, " ")
      .trim();

  MQ.cleanKeywords = (list) =>
    Array.from(new Set((list || []).map(MQ.normalize).filter(Boolean)));

  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  // Words of 3 characters or fewer must stand alone ("ai" must not match "rain").
  // Longer words match anywhere ("asmr" also catches "ASMRtist" and "#asmrsounds").
  MQ.createMatcher = (list) => {
    const words = MQ.cleanKeywords(list);
    const rules = words.map((word) => ({
      word,
      re:
        word.length <= 3
          ? new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(word)}(?![\\p{L}\\p{M}\\p{N}])`, "u")
          : new RegExp(escape(word), "u")
    }));

    return {
      words,
      active: rules.length > 0,
      // Returns the first blocked word found in any of the texts, or null.
      find(...texts) {
        if (!rules.length) return null;
        const haystack = texts.map(MQ.normalize).join("\n");
        const hit = rules.find((r) => r.re.test(haystack));
        return hit ? hit.word : null;
      }
    };
  };

  // Reads title, channel, description and tags out of a YouTube watch page.
  MQ.parseWatchPage = (html) => {
    const marker = '"videoDetails":';
    const at = String(html).indexOf(marker);
    if (at === -1) return null;
    const start = at + marker.length;
    if (html[start] !== "{") return null;

    // Walk to the matching brace, ignoring braces inside strings.
    let depth = 0;
    let inString = false;
    for (let i = start; i < html.length; i++) {
      const c = html[i];
      if (inString) {
        if (c === "\\") i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          const d = JSON.parse(html.slice(start, i + 1));
          return {
            videoId: d.videoId || "",
            title: d.title || "",
            channel: d.author || "",
            description: d.shortDescription || "",
            tags: (d.keywords || []).join(" ")
          };
        } catch (e) {
          return null;
        }
      }
    }
    return null;
  };

  MQ.hash = (text) => {
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };

  if (typeof module !== "undefined") module.exports = MQ;
})(typeof globalThis !== "undefined" ? globalThis : this);

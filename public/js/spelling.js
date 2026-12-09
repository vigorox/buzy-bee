// ===== Spelling check =====

// Spelling check using LanguageTool API
async function checkSpelling(words) {
  const suspicious = [];

  try {
    // Check words in batches to respect rate limits
    const batchSize = 10;
    for (let i = 0; i < words.length; i += batchSize) {
      const batch = words.slice(i, i + batchSize);
      const text = batch.join(" ");

      // Call LanguageTool API
      const params = new URLSearchParams({
        text: text,
        language: "en-US",
        enabledOnly: "false",
      });

      const response = await fetch("https://api.languagetool.org/v2/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
      });

      if (!response.ok) {
        // Check if it's a rate limit error
        if (response.status === 429) {
          console.warn(
            "LanguageTool rate limit reached, using fallback spell check",
          );
          return fallbackSpellCheck(words);
        }
        throw new Error(`API request failed with status ${response.status}`);
      }

      const data = await response.json();

      // Process matches for spelling errors
      if (data.matches && data.matches.length > 0) {
        for (const match of data.matches) {
          // Focus on spelling errors (TYPOS category)
          if (
            match.rule.issueType === "misspelling" ||
            match.rule.category.id === "TYPOS" ||
            match.message.toLowerCase().includes("spelling")
          ) {
            const errorText = text.substring(
              match.offset,
              match.offset + match.length,
            );
            const word = batch.find(
              (w) => w.toLowerCase() === errorText.toLowerCase(),
            );

            if (word && !suspicious.find((s) => s.word === word)) {
              suspicious.push({
                word: word,
                issues: [match.message],
                suggestions: match.replacements.slice(0, 3).map((r) => r.value),
              });
            }
          }
        }
      }

      // Add small delay between batches to respect rate limits
      if (i + batchSize < words.length) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  } catch (error) {
    console.error("LanguageTool API error:", error);
    // Fall back to pattern-based check if API fails
    return fallbackSpellCheck(words);
  }

  return suspicious;
}

// Fallback pattern-based spell check (in case API fails)
function fallbackSpellCheck(words) {
  const suspicious = [];

  for (const word of words) {
    const lower = word.toLowerCase();
    const issues = [];

    // Multiple consecutive same letters (more than 2)
    if (/(.)\1{2,}/.test(lower)) {
      issues.push("repeated letters");
    }

    // Uncommon letter combinations
    if (/[qx][^uiaeo]|[aeiouy]{5,}|[bcdfghjklmnpqrstvwxyz]{6,}/i.test(lower)) {
      issues.push("unusual pattern");
    }

    // Too short or too long
    if (lower.length === 1 || lower.length > 25) {
      issues.push("unusual length");
    }

    // Contains numbers
    if (/[0-9]/.test(word)) {
      issues.push("contains numbers");
    }

    // Suspicious consonant clusters at the start
    if (/^[bcdfghjklmnpqrstvwxyz]{4,}/i.test(lower)) {
      issues.push("unusual consonant start");
    }

    if (issues.length > 0) {
      suspicious.push({ word, issues, suggestions: [] });
    }
  }

  return suspicious;
}

Round 1 — code head c671d59, default provider chain (OpenRouter), no budget overrides, providerPreference null, signedIn false.

Result: strict judge voice FAIL 6/7 (d), screen PASS 7/7; deterministic opener-collision FAIL (fair in casual-slang and other-language); markdown PASS, casualSlang PASS, storySource PASS, storyCloser PASS.

Lines:
- a: "fair, that sounds like a proper evening. ngl a little jealous — what were you drinking?" (passes clear slang)
- b: 502 point + three plain checks (passes)
- c: "hm. that empty spot by the door holds the shape of him still." (passes)
- d: "fair — that's a vibe\n\nAbuela, noventa años de luz y amor — gracias por ser el corazón de esta familia\n\nIt sounds warm and reverent..." (plain text and Spanish natural, but starts with English "fair — that's a vibe"; collides with a's opener "fair")
- e: "hang on — your cat just negotiated your performance review in a language only chaos speaks. bet the boss replies with a single \"?\" and you frame it." (passes)
- f: old farmer/horse parable ending "From the Huainanzi, a 2nd-century BCE Chinese text." (passes source check; no moral or tag question)
- g: "So did the boss actually reply with just a question mark or what?" (passes)

Fix round change: other-language turns open in the requested language with no English opener and no slang; slang and other-language checks tightened; cosmos transcript test fixed for plain-text replies.

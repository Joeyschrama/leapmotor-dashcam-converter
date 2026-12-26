# Contributing

Thanks for helping! The most useful thing you can do is **test the tool with your own car and tell us how it went**. Only the Leapmotor B05 has been tested so far.

## Report your car model

Open a [model report](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues/new?template=model_report.yml) and say which model you have, whether it worked, and what the files look like. This helps every owner of that model.

## Other ways to help

- **Found a bug?** Open a [bug report](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues/new?template=bug_report.yml). Please include your browser and device.
- **Have an idea?** Open a [feature request](https://github.com/Joeyschrama/leapmotor-dashcam-converter/issues/new?template=feature_request.yml), or start a conversation in [Discussions](https://github.com/Joeyschrama/leapmotor-dashcam-converter/discussions).
- **Translations, wording, docs:** pull requests are welcome.

> [!IMPORTANT]
> Please don't attach dashcam videos or screenshots that show other people, license plates or your home. If a file doesn't convert, tell us its size and the first lines of the file name instead.

## Translating

Every language is one file in [`lang/`](lang), for example [`lang/nl.js`](lang/nl.js). The English file, [`lang/en.js`](lang/en.js), is the reference.

**Fix a translation:** edit the text in the file of that language and open a pull request. On GitHub you can do this in the browser with the pencil icon.

**Add a language:**

1. Copy `lang/en.js` to `lang/xx.js`, where `xx` is the language code (for example `ja`).
2. Change the first line to `LeapI18n.add('xx', 'Name in that language', {` and translate the texts on the right of each line. Keep these as they are: the keys on the left, `{placeholders}` such as `{n}` or `{name}`, and `{b}…{/b}` and `{a}…{/a}` (bold and link). "Lossless" also stays "Lossless" in every language.
3. For words that change with a number (`clips.count`), give every form your language has. English has `one` and `other`; [this table](https://cldr.unicode.org/index/cldr-spec/plural-rules) lists the forms per language.
4. Add `<script src="lang/xx.js"></script>` to `index.html`, next to the other languages.
5. Run `node test-lang.js`. It reports missing texts and wrong placeholders. Then open `index.html` and pick your language to see it.

Languages that are written right to left (Arabic, Hebrew) need layout work first; open an issue if you want to help with that.

## Working on the code

There is no build step and there are no dependencies, and that is on purpose: what's in the repository is exactly what runs. Please keep it that way (no frameworks, no bundlers, no external scripts or fonts), and keep the Content-Security-Policy as strict as it is.

| File | Purpose |
|---|---|
| `converter.js` | H.264 parsing and MP4 writing, no browser needed |
| `encoder.js` | Edit mode: re-encoding with WebCodecs |
| `i18n.js`, `lang/` | Translations: helper, and one file per language |
| `app.js` | User interface |
| `index.html` | Layout, styling and the Content-Security-Policy |
| `test.js` | Self-check against real recordings |
| `test-lang.js` | Checks that every language has all texts |

1. Fork the repository and make your change.
2. Open `index.html` in your browser to try it. No server is needed.
3. Run the self-check with a few real `.h264` files (Node.js 18 or newer):

   ```bash
   node test.js path/to/*.h264
   node test-lang.js
   ```

4. Open a pull request and describe what changed and how you tested it. Check light and dark mode, and a phone-sized window, if you changed the interface.

Be kind: see the [Code of Conduct](CODE_OF_CONDUCT.md).

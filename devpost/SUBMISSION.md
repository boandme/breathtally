# BreathTally — Devpost submission

## Project name
BreathTally

## Tagline
Count a child's breathing from phone video, on the device, and get told when your own count and the video disagree before you classify fast breathing.

## Track
SHIP (Buildathon)

## About the project

### Inspiration
I kept reading about pneumonia and kept running into the same number. WHO says pneumonia killed 740,180 children under 5 in 2019, and that in a child with cough or difficult breathing it is diagnosed by fast breathing or chest indrawing. Fast breathing, in most places where those children live, means a health worker watching a chest and counting breaths for one minute, then comparing that count to a cut-off: 60 for babies under 2 months, 50 up to a year, 40 up to five years.

Then I found a study in the Journal of Tropical Pediatrics that said it plainly: "Manual assessment of respiratory rate (RR) in children is unreliable", young children "seldom remain calm for a full minute", and "inaccurate RR assessments are common and can result in misdiagnosis of suspected pneumonia." A count that is off by five breaths can move a child across the line, toward antibiotics they don't need or away from treatment they do.

Existing tools help a person count (tap timers and the WHO ARI timer). I wanted something that watches the same minute independently and speaks up when the two counts don't match.

### What it does
BreathTally is a web app for community health workers and the people who train them.

- **Count**: point the phone camera at the child's chest and belly (or open a recorded clip, or use a built-in simulated clip), drag a box over the part that moves, pick the child's age, and tap once per breath for 30 or 60 seconds. BreathTally watches the same minute.
- **Two counts, compared**: the app estimates the breathing rate from the video and compares it to the tap count. If they are more than 5 breaths per minute apart, it asks for a recount instead of choosing one. If they agree, it shows their average next to the WHO IMCI fast-breathing cut-off for that age, and warns when the result is within 5 breaths of the cut-off.
- **A clear next step**: every result ends with one action. If the counts disagree, or a 30-second count lands within 5 breaths of the cut-off, it asks for a recount (a full minute, as WHO guidance counts). Otherwise it says what to record, reminds the worker that breathing rate is one sign among several in their IMCI chart, and gives a one-line summary they can copy into a register.
- **It can refuse**: a trained quality model decides whether the video signal is trustworthy. A shaking camera, a wriggling child or a box that misses the chest produces a messy signal, and BreathTally says it has no number and names the features that pulled the score down (for example, competing rhythms or irregular breath intervals), rather than guessing.
- **It shows its work**: every result includes the breathing waveform, the breaths the video detected and the user's taps on the same timeline.
- **Practice**: simulated clips with a hidden rate, chosen close to the age cut-off where errors matter most. After each 30-second round the trainee sees their error and whether their count would have put the child on the right side of the cut-off. Progress stays in the browser.
- **Method page**: the full pipeline, the quality model's weights, benchmark results and the limits, stated plainly.

The video never leaves the phone. Each frame is reduced to a 24 × 24 grid of brightness values inside the box, and only the one-number-per-frame motion signal is analysed.

It is an educational prototype, not a medical device, and it does not diagnose anything.

### How we built it
BreathTally is a Next.js (App Router, TypeScript) app styled with Tailwind CSS, with no external services or keys. The live site is a static build on GitHub Pages that runs the API route handlers in the browser, so nothing is uploaded; the same code also runs as server API routes on a Node host.

**Video to motion signal (in the browser).** About 15 times a second, the box is drawn into an offscreen canvas and averaged down to 24 × 24 grey pixels. Each frame's mean brightness is removed so lighting flicker and auto-exposure don't look like breathing. Every one of the 576 pixel time series is band-pass filtered to 0.2–1.8 Hz (12–108 breaths per minute) with a zero-phase Butterworth filter written from the biquad equations. Then principal component analysis by power iteration finds the single pattern of change shared by the most pixels. When a chest and belly rise and fall, that shared pattern is the breathing, wherever the edges and fabric folds are.

**Signal to rate.** The `/api/analyze` handler takes the signal, the taps and the age band. It makes two independent estimates: the peak of a Hann-windowed periodogram with sub-bin interpolation, and a breath-by-breath count of upward crossings with hysteresis. The spectral estimate is reported and the breath count is used as a check.

**The quality gate (machine learning).** A seeded simulator renders a stylised infant lying on a blanket, frame by frame, with a known breathing rate, and controllable sensor noise, camera shake, lighting flicker, gross body movements, faint breathing and rate drift. I generated 360 clips, ran each through the exact pipeline the app uses, computed six features (how much of the signal power sits in the main rhythm, how far the main rhythm stands above the next one, the gap between the two estimates, breath-interval irregularity, motion coherence across the box, recording length) and labelled each clip by whether the estimate landed within 3 breaths per minute of the truth. A logistic regression trained on 270 of them gets 94% of accept/refuse decisions right on the 90 clips it never saw. The weights ship as a small JSON file and `npm run train` reproduces them.

**Cross-check and reference.** Tap rate comes from the intervals between taps. The agreement margin, near-cut-off warning and the WHO IMCI cut-offs live in one small module with unit tests.

**Benchmark.** `npm run benchmark` renders 120 new clean clips and 120 new hard clips (none used in training) and runs the full pipeline. The Method page can also run any single clip live, so a judge can check it.

### Challenges we ran into
- **Making motion, not light, the signal.** The simplest approach, averaging the brightness inside the box, is swamped by lighting flicker and auto-exposure. Removing each frame's mean and letting PCA find the shared, band-limited change across 576 pixels made the signal follow the chest instead of the lights.
- **Ground truth.** I have no ethical way to film sick children, and I wasn't willing to make up accuracy numbers. Building a simulator with a known rate gave me honest ground truth for training and testing, and it doubles as the demo and the practice mode. It also means my numbers only describe simulated clips, and I say that everywhere they appear.
- **Knowing when to stay quiet.** A tool that always produces a number is the most dangerous version of this idea. I had to design "no number" as a real, explained output and train a model specifically to decide when to give it, then build the result screen around both cases.
- **A test camera that fooled the rhythm detector.** Chrome's fake webcam shows a spinning pattern, and the pipeline found a clean, steady rhythm in it at about 99 per minute with high signal quality. The quality model only judges whether a rhythm is clean, not whether it is a child. That is exactly why the tap cross-check exists: the counts disagreed by more than 60 per minute and the app asked for a recount. I also added a plain warning whenever a rhythm is 90 per minute or faster.
- **Speed.** Rendering and analysing hundreds of clips in plain TypeScript was slow. Rendering only the box region cut a clip from about three seconds to under one, and running PCA by power iteration avoids building a 576 × 576 covariance matrix for every clip.

### Accomplishments that we're proud of
- On held-out clean simulated clips the app gave a number for 100% of them with a mean error of 0.2 breaths per minute. On the hard set it gave a number for 70%, and when it did, 95% were within 3 breaths per minute (mean error 1.3). The clips it refused had a mean error of 14.7 breaths per minute, which is exactly the kind of number it should not have shown. Simulated clips are much easier than a real clinic, so these numbers show the pipeline works as designed, not that it is clinically accurate.
- No image ever leaves the device, and the whole thing runs with no accounts, keys or paid services.
- The practice mode turns the simulator into a training tool: rates sit near the cut-off, so a trainee learns what a five-breath error means for a real decision.

### What we learned
- In a health tool, refusing with a reason is a feature. The quality gate changed how I designed every other screen.
- Classical signal processing plus a small, inspectable model can be the right amount of machine learning: every weight is on the Method page.
- How the WHO IMCI cut-offs are written ("50 breaths per minute or more") matters for the code: the cut-off itself counts as fast breathing, and there is a unit test for it.

### What's next
- Validate on real recordings with expert breath counts, such as the public annotated infant video dataset released with AIRFlowNet (AIR-125), and then with clinical partners under ethics approval.
- Test on low-cost Android phones and add offline install so it works without a signal.
- Translate the interface and add audio prompts for low-literacy settings.
- Let trainers set up practice sessions and export results for supervision.

## Real-world applications
- Community health workers and nurses assessing children with cough or difficult breathing, as a second count before classifying fast breathing.
- Training programmes for integrated management of childhood illness, using the practice mode with known-rate clips.
- Supervisors reviewing counting accuracy without needing patient video.

## Third-party tools, datasets and open-source components
- Next.js, React, Tailwind CSS, TypeScript (open source, MIT / Apache-2.0)
- Vitest for tests, tsx to run training and benchmark scripts, Playwright for screenshots (open source)
- No external datasets: all clips are generated by the simulator in `lib/synth.ts`
- Reference cut-offs: WHO Integrated Management of Childhood Illness chart booklet
- All code, the simulator, the signal processing and the quality model are new work for this hackathon.

## References
- World Health Organization. Pneumonia in children (fact sheet). https://www.who.int/news-room/fact-sheets/detail/pneumonia
- World Health Organization. Integrated Management of Childhood Illness chart booklet (WHO AFRO edition). https://www.afro.who.int/sites/default/files/2017-06/chartbooklet.pdf
- Stratil AS, Ward C, Habte T, et al. Evaluating the Interrater Agreement and Acceptability of a New Reference Tool for Assessing Respiratory Rate in Children under Five with Cough and/or Difficulty Breathing. Journal of Tropical Pediatrics, 2021;67(2). https://pmc.ncbi.nlm.nih.gov/articles/PMC8201841
- Manne SKR, Zhu S, Ostadabbas S, Wan M. Automatic Infant Respiration Estimation from Video: A Deep Flow-based Algorithm and a Novel Public Benchmark (introduces AIRFlowNet and the AIR-125 dataset). arXiv:2307.13110, 2023. https://arxiv.org/abs/2307.13110

## Built with
Next.js, React, TypeScript, Tailwind CSS, Node.js, Canvas API, MediaDevices API, Vitest, Playwright, GitHub Pages

## Links
- GitHub: https://github.com/boandme/breathtally
- Website: https://boandme.github.io/breathtally/

# Decision Studio · Is the extra check worth it?

A runnable source-derived sample from an earlier Reviewer Web A checkpoint. A fictional shop compares a cheap draft it must review with a more expensive checked result. Change assumptions, inspect the decision, save a revision, and download the matching printable HTML and JSON.

## Try it

Use a local loopback server (Python 3 standard library). Open the printed address in a current browser.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/studio.html`.

1. The fictional baseline shows Draft $48 and Checked $74 expected net.
2. Change Checked usability from 95% to 73%; Draft leads by $0.40. Change to 74%; Checked leads by $0.80.
3. Save the revision before downloading. The printable HTML and JSON are tied to its inputs and SHA-256.
4. Reload the saved address, or reopen the JSON. An altered result is rejected; an uncommitted or invalid edit cannot release an older download.
5. Reset to the initial example. Set Checked review to 85 minutes to tie, then 86 to make Draft lead by $0.40. Only review time changes.

Use fictional values. The address contains the assumptions. The file integrity check does not prove authorship, economic accuracy or trusted external provenance.

## Verify

```sh
node --test test_studio.mjs
sha256sum -c SHA256SUMS
```

The calculation, snapshot, printable report, browser logic, navigation and styling are original code. See [SOURCE.md](SOURCE.md). The standalone page removes links to the excluded private proposal and proof pages. The test file, docs and CI are new.

This sample is not the latest private Reviewer Web front door, a live pricing recommendation, measured AI performance or proof of hosted/human acceptance. No live inference, account, purchase, telemetry or private datasets are required.

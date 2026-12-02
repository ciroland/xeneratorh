# Anthropic Connectors Directory — submission sheet

Ready-to-paste answers for the MCP connector form (claude.ai → directory management → MCP connector).
Check every tool once as a custom connector in Claude before submitting (the form asks you to confirm it).

| Field | Value |
|---|---|
| Name | Xeneratorh |
| Server URL | `https://xeneratorh.vercel.app/mcp` |
| Transport | Streamable HTTP (stateless) |
| Authentication | None |
| Homepage | https://xeneratorh.vercel.app |
| Documentation | https://github.com/ciroland/xeneratorh |
| Privacy policy | https://xeneratorh.vercel.app/privacy |
| Support | https://github.com/ciroland/xeneratorh/issues |
| Category | Design / Creative · Productivity |
| License | MIT (open source) |

**Short description (≤ 80 chars)**
Turn HTML animations into real videos: reels, explainers, logo reveals, charts.

**Long description**
Xeneratorh lets Claude make real video files from HTML, CSS and JavaScript. Ask for a vertical reel for TikTok, Instagram or YouTube Shorts, a 16:9 explainer or intro, an animated logo, a lower third or an animated chart, and Claude writes the composition from ready-made templates, checks key frames visually, and renders it in the cloud to MP4, WebM, MOV (with transparency) or GIF, returning a download link. Free with limits; open-source skill available for unlimited local rendering.

**Tools**

| Tool | Title | Read-only | Destructive | What it does |
|---|---|---|---|---|
| `get_guide` | Get Xeneratorh guide | yes | no | Returns the authoring guide (workflow, runtime API, design rules, recipes). |
| `get_template` | Get video template | yes | no | Returns a starter HTML template (reel, explainer, logo, chart, blank). |
| `preview_frames` | Preview video frames | yes | no | Renders key frames to one contact-sheet image plus page errors. |
| `render_video` | Render video | no | no | Starts a cloud render and returns a job_id. Creates a downloadable file (deleted after 7 days). |
| `get_render_status` | Get render status | yes | no | Returns rendering / done (download URL) / failed (reason). |

**Example prompts**
1. "Make a 12-second vertical reel with 3 tips for filming on your phone, black and yellow."
2. "Animate a logo reveal for 'Nova Studio' in 4 seconds and export it with a transparent background."
3. "Create a 16:9 video showing these monthly sales as an animated bar chart: Jan 12, Feb 18, Mar 25, Apr 31."

**Test notes for reviewers**
No account needed. Typical flow: get_guide → get_template → preview_frames → render_video → get_render_status (poll every ~15 s; a 10 s 1080p video takes about 2–3 minutes on the free tier).
Limits: up to 1920×1080 / 1080×1920, 540 frames (18 s at 30 fps), shared daily quota. Assets must be public https URLs; private network addresses are blocked.

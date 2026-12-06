"""Package the built Vite frontend + generated ETL JSON datasets into a single zero-server standalone HTML file."""

from __future__ import annotations

import argparse
from pathlib import Path

from config import ROOT_DIR


def escape_script_tag(text: str) -> str:
    return text.replace("</script>", "<\\/script>").replace("</SCRIPT>", "<\\/SCRIPT>")


def build_standalone(out_path: Path) -> Path:
    dist_dir = ROOT_DIR / "web" / "dist"
    assets_dir = dist_dir / "assets"
    data_dir = dist_dir / "data"

    css_files = sorted(assets_dir.glob("*.css"))
    js_files = sorted(assets_dir.glob("*.js"))
    if not css_files or not js_files:
        raise FileNotFoundError("Missing built assets in web/dist/assets. Run `npm run build` inside web/ first.")

    css_text = "\n".join(p.read_text(encoding="utf-8") for p in css_files)
    js_text = "\n".join(p.read_text(encoding="utf-8") for p in js_files)

    vec_json = (data_dir / "vectormap.json").read_text(encoding="utf-8")
    atlas_json = (data_dir / "atlas.json").read_text(encoding="utf-8")
    audit_json = (data_dir / "audit_report.json").read_text(encoding="utf-8")
    pol_path = data_dir / "political_atlas.json"
    pol_json = pol_path.read_text(encoding="utf-8") if pol_path.exists() else "null"

    # Zero external CDN dependencies & classic inline <script> (no type="module")
    # so it renders and reloads reliably under strict CSP, srcdoc iframes, WebViews, or file://
    html = f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>IndusCiv — 全球产业迁徙与政治格局变迁图谱 | Industrial & Political Atlas</title>
    <style>
{css_text}
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      window.addEventListener('error', function (ev) {{
        var r = document.getElementById('root');
        if (r && !r.childElementCount) {{
          r.innerHTML = '<div style="padding:24px;color:#edeae4;font-family:sans-serif"><h3>IndusCiv Render Error</h3><pre style="color:#e04f44;white-space:pre-wrap">' + (ev.message || String(ev)) + '</pre></div>';
        }}
      }});
      window.__INDUSCIV_BUNDLE__ = {{
        vectorMap: {escape_script_tag(vec_json)},
        atlas: {escape_script_tag(atlas_json)},
        audit: {escape_script_tag(audit_json)},
        politicalAtlas: {escape_script_tag(pol_json)}
      }};
    </script>
    <script>
(function(){{
{escape_script_tag(js_text)}
}})();
    </script>
  </body>
</html>
"""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8")
    print(f"[Standalone] Built {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a single-file standalone IndusCiv HTML atlas.")
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT_DIR / "dist" / "indusciv_standalone.html",
        help="Destination HTML path.",
    )
    args = parser.parse_args()
    build_standalone(args.out)


if __name__ == "__main__":
    main()

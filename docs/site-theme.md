# Site theme customization

The public site theme is stored in the private `SECURITY_KV` namespace and served through the Worker API.

## Administrator permissions

- `site:theme`: open the theme editor and publish color changes.
- `assistant:knowledge`: view the knowledge status and upload a replacement Markdown knowledge file.

These permissions are independent of portfolio permissions. The Worker checks them server-side. The primary administrator retains all permissions and can grant or revoke them for other administrators.

## Color tokens

The theme editor stores separate palettes for light and dark modes. Each light/dark palette contains the core colors plus independently configurable visual layers and component behavior:

| Field | Purpose |
| --- | --- |
| `primary` | Main accent and primary buttons |
| `primaryHover` | Hover state for primary actions |
| `primarySoft` | Soft accent surfaces |
| `bg` | Page background |
| `surface` | Cards and elevated surfaces |
| `subtle` | Low-emphasis surfaces |
| `border` | Dividers and outlines |
| `text` | Main text |
| `muted` | Secondary text |
| `gradientStart`, `gradientMid`, `gradientEnd` | Three stops of the primary button gradient |
| `glow` and `glowOpacity` | Shadow and glow color/intensity |
| `bgGlow1`, `bgGlow2` and their opacity fields | Independent radial background layers |
| `glassStart`, `glassEnd` and opacity fields | Glass surface gradient layers |
| `edge`, `edgeOpacity` | Translucent glass/card outlines |
| `buttonText` | Primary button label color |
| `ctaSheen`, `ctaSheenOpacity` | Highlight layer on the call-to-action band |
| `ctaButtonBg`, `ctaButtonText` | Call-to-action button colors |
| `buttonRadius`, `cardRadius` | Button and card corner radii in pixels |
| `headerBlur` | Header backdrop blur in pixels |
| `buttonLift`, `cardLift` | Hover elevation in pixels |
| `buttonHoverBrightness` | Button hover brightness percentage |

Color fields must be six-digit hexadecimal colors. Opacity fields are integers from 0–100; radius, blur, and lift values are bounded pixel integers; hover brightness is 100–150. Older nine-color palettes remain compatible and receive defaults for newly introduced fields. Invalid palettes are rejected by the Worker.

## API

- `GET /api/site/theme`: public, read-only endpoint used by the site to load the current palette.
- `PUT /api/site/theme`: requires an authenticated administrator with `site:theme`; validates and stores both palettes in KV.

The public site applies all palette fields through CSS custom properties, including independent radial background layers, glass gradients, button gradients, glow/edge strength, CTA colors, radii, blur, and hover behavior. The existing light/dark mode switch remains a visitor preference and selects the corresponding saved palette.

## Publishing

In the management panel, open **شخصی‌سازی تم**, adjust the light and dark colors, review the live preview, and select **ذخیره و انتشار تم**. **بازگردانی مقادیر پیش‌فرض** only resets the editor preview; it does not publish until the save action is used.

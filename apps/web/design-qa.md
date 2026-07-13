# Design QA — dashboard Signes

- Source visual truth: `C:\Users\Timmor\.codex\generated_images\019f536f-3d17-71c0-9609-78be42fd373d\exec-70901896-1954-4dad-af15-b03ef9351983.png`
- Implementation screenshot: `C:\Informatics\Signs\apps\web\qa\dashboard-desktop.png`
- Mobile screenshot: `C:\Informatics\Signs\apps\web\qa\dashboard-mobile.png`
- Viewports: 1440 × 1024 desktop and 390 × 844 mobile
- State: signed-in dashboard, light theme, lesson 4 in progress

## Full-view comparison evidence

The source and browser-rendered implementation were opened together and compared at the same desktop viewport. The implementation preserves the source hierarchy: slim navigation, greeting, animated editorial path, large alphabet lesson title, 12-step progress, dominant cobalt CTA, two lightweight actions, hands-only imagery, asymmetric crop, and blue kinetic plane.

## Fidelity surfaces

- Fonts and typography: DM Sans closely matches the neo-grotesk source. Display scale, weight contrast, compact tracking and small UI labels preserve the intended hierarchy.
- Spacing and layout rhythm: navigation width, hero split, large whitespace and action spacing match the source. The responsive layout was separately checked and corrected to prevent mobile title clipping.
- Colors and visual tokens: warm white, graphite, cobalt and restrained terracotta match the approved direction with accessible contrast.
- Image quality and asset fidelity: a dedicated hands-only editorial asset is used at full resolution. No placeholder, CSS drawing or portrait replaced the target imagery.
- Copy and content: approved French lesson, progress, duration, review and camera copy is present without lorem ipsum.

## Interaction and browser evidence

- Primary `Continuer` action opens the three-step lesson dialog.
- Lesson transition from step 1 to step 2 was verified.
- Explorer navigation and dictionary search filtering were verified.
- Desktop and mobile layouts were rendered in the browser.
- Browser console checked: no warnings or errors.
- Camera activation was not accepted during QA because browser permission is user-controlled; its pre-permission state was rendered and the failure state is implemented.

## Comparison history

1. Initial mobile capture exposed a P2 title overflow at 390 px.
2. Reduced the responsive display scale, tightened tracking, constrained the heading and added main-surface overflow containment.
3. Post-fix mobile evidence shows the complete `Alphabet LSF` title, CTA and actions within the viewport.

## Follow-up polish

- P3: the generated mock contains a small terracotta directional flourish beside the CTA; the implementation keeps terracotta for the streak indicator to avoid adding a decorative non-functional asset.
- P3: the mock’s blue foreground plane is more angular; the implementation uses a smoother responsive crop to avoid awkward tablet intersections.

final result: passed

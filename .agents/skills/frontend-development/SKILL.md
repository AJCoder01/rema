---
name: frontend-development
description: "Implement or revise approved UI behaviour using the existing design system. Skip for visual exploration without an approved direction and standalone interface audits."
---

# Frontend development

## Inputs

Use the approved design direction, required journeys, supported viewports, and existing tokens and components. Surface material design gaps before making new visual decisions.

## Workflow

1. Map each screen to user tasks and the states it needs. Reuse design system tokens and components. Use $web-design-guidelines to check interface quality when available. Use $frontend-design only to evaluate the approved direction or explore a requested alternative.
2. Implement responsive layout and semantic interactions. Verify tab order, visible focus, keyboard access, labels, contrast, touch targets, and reduced-motion behaviour.
3. Cover loading, empty, success, and error states with actions that let users continue or recover. Validate forms at the right boundaries, show usable errors, preserve valid input, and account for repeated submissions.
4. Exercise the primary and failure journeys in a browser. Inspect actual renders and interactions at representative mobile and desktop widths, checking overflow, focus, disabled or pending controls, and layout transitions.
5. Compare the rendered interface with the approved direction. Record the viewports, states, and behaviours checked and any material deviations or gaps.

## Completion

The primary journey and state transitions work, responsive layouts and interactions have browser evidence, and accessibility issues or unverified cases are documented.

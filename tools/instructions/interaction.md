## Interaction consistency

Use tap destinations on every grid. Do not offer a joystick or D-pad there, even when a legacy preference is enabled. Keep the optional joystick on the free-roam street. Keep the map and camera steady while walking, stopping or arriving on the same floor. Show the path and Stop without a walking status message. Reserve the control space throughout the walk. Verify fixed scenery frame by frame with `node tests/square-steady-ui.cjs` and check the bakery and loft with `node tests/interior-controls.cjs`.

Use the same gesture for the same kind of task across scenes. For visible interactive objects, route taps on the object and its label through one action. For a usable two-way passage, let the player tap either end to approach and cross in one action, or walk there first and tap. Arrive beside the matching opening with the party. Walking past, rotating the camera, cancelling and resuming a save must never trigger an extra crossing. Respect locked, hidden and one-way routes.

Back returns to the panel that opened the current one. Preserve the selected character and show the same confirmation and cost through every entry point. For each new interaction, audit its reverse and similar existing interactions. Test direct taps, labels, manual approaches, interrupted walks and return trips on phone-sized screens. See [interaction checks](../../design/interaction-consistency.md).


# Pulse-driven RC reference

Upload pulse-rc.circuit in WebOS Files. Open it with CircuitJS. The horizontal resistor is 1 kΩ and the capacitor to ground is 1 µF. The output arrow and the oscilloscope both measure the capacitor's top terminal relative to ground. The synthetic source alternates between 0 and 5 V at 50 Hz with 10 ms at each level. Its half-cycle phase offset places rising edges at 10 ms + n × 20 ms. The maximum timestep is 2 µs.

Use a 20 ms cycle with at least 9 ms at zero before the measured edge. Sample 1, 2 and 5 ms into the high pulse. At each sample require the observed voltage to be within 0.05 V of 5 × (1 − exp(−t/1 ms)), or 3.16060, 4.32332 and 4.96631 V. Use the first solver sample at or after each target (within 5 µs). A late cycle starts with less than 0.00023 V of residual charge. A SPICE implementation can approximate the ideal edge with a 1 µs ramp within this tolerance.

Use File → Save As to My files and save a .circuit copy. Close the window, reopen the copy in CircuitJS, and repeat. The native canvas displays the editable components above the capacitor scope. The numerical replay uses CircuitJS1.ontimestep and getElements on this same running simulator.

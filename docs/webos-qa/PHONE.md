# Circuit Simulator (CircuitJS) on WebOS

November 26, 2026. Tested in Chrome 158.0.8127.92 on a physical Samsung Galaxy S10+ at 411 CSS pixels, and in desktop Chromium 158.0.8127.36 at 820 and 1300 CSS pixels. The signed-in replay used disposable WebOS accounts and the release viewer on loopback. The hosted replay exercised guest temporary My files.

## Edit, save and reopen a simulated divider

1. In the WebOS menu, choose Electronics → Circuit Simulator (CircuitJS). The simulator starts with a 10 V source, two 10 kΩ resistors and a simulated 5 V output.
2. Double-tap the lower resistor and enter 20000 ohms. The output changes to 6.66667 V.
3. Tap **Save As**, type a name such as `Graphical divider` and save. My files contains an editable `Graphical divider.circuit`. Canceling a second Save As preserves the existing file.
4. In **Save location**, use **Save probe readings** to write the voltage snapshot to a CSV. For an image, use the simulator hamburger → File to export PNG or SVG. The bare name receives the matching suffix.
5. Close the window and open the saved circuit from My files. Change the lower resistor to 30000 ohms. The simulated output changes to 7.5 V. **Save to My files** updates the original path and keeps the design editable.
6. Enter 40000 ohms for an unsaved 8 V result. Close and choose **Keep editing** to retain this edit. Close again and choose **Discard changes** to keep the previously saved 7.5 V circuit.

The phone toolbar uses the WebOS dark theme and keeps Save As visible above the simulator. The native File menu follows that theme. Desktop keeps the native File menu visible. The saved-window close ends the simulation and removes the iframe. WebOS still asks about unsaved edits and the browser stays responsive after close.

![Galaxy S10+ showing a simulated 6.67 V result](phone-divider.png)

![Galaxy S10+ showing the reopened and resaved 7.5 V divider](phone-reopen.png)

## Coverage

| Workflow group | Physical S10+ | Desktop Chromium |
| --- | --- | --- |
| Start the simulator and measure the built-in divider | Passed | Passed |
| Edit a graphical component and recompute its output | Passed | Passed |
| Save, reopen via My files and revise the editable circuit | Passed | Passed |
| Export exact probe values to CSV | Passed | Passed |
| Export a PNG and an SVG through the native File menu | Passed | Passed at 1300 CSS pixels |
| Keep editing or discard during window close | Passed | Passed |
| Load the RC and rectifier examples and verify their behavior | Pending | Pending |
| Build a blank design or use the wider library and scopes | Pending | Pending |
| Pause and resume a simulation and run independent windows | Pending | Pending |
| Exercise legacy TXT import and revision-conflict recovery | Pending | Pending |

Phone and desktop cover six of ten groups. The phone passed the selected baseline. The desktop remains below the 80% target. Twelve WebOS Files association checks also passed.

## Release and source

The exact release viewer is `bf112eb8a95190ee4c13ce4b3530e570d53ea5571dfc95b35e083e1e97a58948`. The WebOS runtime source commit is `452a11543aab08bcd321cfed5e42bc82d1e031e9`. The package uses the existing pinned CircuitJS simulator build. Its GPL corresponding-source ZIP includes the updated WebOS integration source and the pinned upstream archive. See the WebOS active release record for asset verification and rollback.

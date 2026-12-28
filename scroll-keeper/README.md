# Scroll keeper

In the Mac app and in Safari 27, scrolling up a little in a long conversation can throw you to its very top
([earendil-works/pi#13531](https://github.com/earendil-works/pi/issues/13531), Pi Roam 1.12.0). This keeps your place.

Pi trusts WebKit to keep your row in place as older messages come above it. WebKit stops doing so after one change of the
page inside a scroll event. A script in the page's head answers "no" to that one question, `CSS.supports("overflow-anchor")`,
so Pi uses the way it already has for older Safaris. Other browsers are left alone.

Measured in the Mac's WebKit, ten wheel steps of 80 px: 58,918 px moved without it, 800 px with it.

Load the page anew after installing or switching it off. Switch it off once Pi has fixed the bug.

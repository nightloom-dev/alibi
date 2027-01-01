# Alibi

Two cameras, clocks that disagree, and two identical cases. Alibi works out which van took which case, and says so only when the evidence allows it.

Being built for HackOrbit 2027, problem 04, *Which van took the case?*

> **Status:** work in progress. There is no runnable code here yet.

## The idea

A model that gets every photo and the witness's words in one prompt can tell a fluent story about the wrong van. Alibi keeps two questions apart:

- **What do the pixels show?** A vision model reads each still on its own, without the other photos or the witness.
- **What does time permit?** Plain code keeps every route that fits the clocks and the walking times, and drops a route only when an observation rules it out.

If more than one route survives, the answer is to hold and make one more check, not to guess.

## License

[MIT](./LICENSE)

# What does a coding agent do between prompts?

I built LoopLens to make repeated actions easier to inspect. Its sample session contains 80 tool calls. One sequence reads a file, searches the project and runs a test five times in a row.

That pattern raises a question. Was the agent verifying progress, or had it stopped making any?

LoopLens lets you inspect the sequence and compare two local sessions. The app works offline in English and French, and the PNG export leaves out commands and paths.

The first release is available on GitHub. If you enjoy developer tooling, there are starter issues for documentation and localization.

https://github.com/ChaimaaAouloul/looplens

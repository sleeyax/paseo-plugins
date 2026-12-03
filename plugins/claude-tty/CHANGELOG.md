# Changelog

## [0.7.1](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.7.0...claude-tty-v0.7.1) (2026-12-03)


### Bug Fixes

* make the other plugins install without a local @getpaseo/client ([#213](https://github.com/sleeyax/paseo-plugins/issues/213)) ([13fc82c](https://github.com/sleeyax/paseo-plugins/commit/13fc82c2d17c30a5cd630630f153456c4a8f9528))

## [0.7.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.6.0...claude-tty-v0.7.0) (2026-11-26)


### Features

* name every plugin in its manifest ([970f6ad](https://github.com/sleeyax/paseo-plugins/commit/970f6addcde7104e2b40e73e74d25d8ce0c5d20d)), closes [#180](https://github.com/sleeyax/paseo-plugins/issues/180)

## [0.6.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.5.0...claude-tty-v0.6.0) (2026-11-09)


### Features

* adopt Paseo 0.13.0–0.14.0 ([5eea4f5](https://github.com/sleeyax/paseo-plugins/commit/5eea4f59141a7565c435bf808ad3a9aa13728a1c))
* **claude-tty:** deprecate the plugin and its adapter ([2a12f13](https://github.com/sleeyax/paseo-plugins/commit/2a12f13999b71ae30e25c542ece2a562a8369d2f))
* **claude-tty:** deprecate the plugin and its adapter ([fe949a3](https://github.com/sleeyax/paseo-plugins/commit/fe949a3a417d79865d24868e3ca899d79dd4b1a6))
* **claude-tty:** keep Paseo's idle cleanup from stopping a running Claude ([90670d3](https://github.com/sleeyax/paseo-plugins/commit/90670d3c8f62a31d9d5f990bc2c6f311dbf140aa)), closes [#168](https://github.com/sleeyax/paseo-plugins/issues/168)
* **claude-tty:** show a question option's preview as a preview ([#162](https://github.com/sleeyax/paseo-plugins/issues/162)) ([0ce8a97](https://github.com/sleeyax/paseo-plugins/commit/0ce8a97321b8e8146a42d200be12f97557f3e03b))


### Bug Fixes

* **claude-tty:** give the adapter 25 seconds to initialize on a cold start ([#167](https://github.com/sleeyax/paseo-plugins/issues/167)) ([1bb53ba](https://github.com/sleeyax/paseo-plugins/commit/1bb53ba178e3c264b21c569fe23116ab8bc60fae))
* **claude-tty:** keep the idle timeout from stopping Claude while its background work runs ([#170](https://github.com/sleeyax/paseo-plugins/issues/170)) ([3a2c1c7](https://github.com/sleeyax/paseo-plugins/commit/3a2c1c7d11ef9769ea31ab9d03b22ea91fdfa13f))
* **claude-tty:** restore a resumed session's earlier prompts ([f53f51e](https://github.com/sleeyax/paseo-plugins/commit/f53f51ec9d0e6e95498345c6ecd0e9e0c80d7962)), closes [#166](https://github.com/sleeyax/paseo-plugins/issues/166)

## [0.5.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.4.0...claude-tty-v0.5.0) (2026-10-21)


### Features

* **claude-tty:** draw the provider icon as Claude's spark with a terminal badge ([#152](https://github.com/sleeyax/paseo-plugins/issues/152)) ([c2511c3](https://github.com/sleeyax/paseo-plugins/commit/c2511c37373442c5e4b50366276403d989b4f833))

## [0.4.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.3.0...claude-tty-v0.4.0) (2026-10-07)


### Features

* **claude-tty:** open the panel as a screen from a sidebar header item ([3704181](https://github.com/sleeyax/paseo-plugins/commit/370418165da836db350781636d7fbe82352a43b7)), closes [#126](https://github.com/sleeyax/paseo-plugins/issues/126)
* **claude-tty:** report the provider unavailable with the adapter's problem ([#130](https://github.com/sleeyax/paseo-plugins/issues/130)) ([dce7b52](https://github.com/sleeyax/paseo-plugins/commit/dce7b526157738251b87a585f2cbb20cb669835d))

## [0.3.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.2.0...claude-tty-v0.3.0) (2026-10-07)


### Features

* **claude-tty:** open a subsession for each background command ([f546d4f](https://github.com/sleeyax/paseo-plugins/commit/f546d4f3df1fd12d7cf2fc6835f5a0e0be4cae3c))
* **claude-tty:** show background commands like subagents ([964366f](https://github.com/sleeyax/paseo-plugins/commit/964366f90128d4cb3d2ee537750a975b023d53ae))

## [0.2.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.1.0...claude-tty-v0.2.0) (2026-10-03)


### Miscellaneous Chores

* **claude-tty:** Synchronize claude-tty versions

## [0.1.0](https://github.com/sleeyax/paseo-plugins/compare/claude-tty-v0.0.1...claude-tty-v0.1.0) (2026-09-25)


### Features

* **claude-tty:** read settings through the 0.9 handle and push them to the adapter ([#80](https://github.com/sleeyax/paseo-plugins/issues/80)) ([ac7e9ee](https://github.com/sleeyax/paseo-plugins/commit/ac7e9ee1df7f7fe2a7df2a89aaadf2427b985f76))

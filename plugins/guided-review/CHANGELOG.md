# Changelog

## [0.7.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.6.0...guided-review-v0.7.0) (2026-12-29)


### Features

* adopt Paseo 0.22.1–0.23.0 (background work on the plugin's own account, guide agent decisions, Discord without its own socket) ([791e61f](https://github.com/sleeyax/paseo-plugins/commit/791e61fb0f172e118f88ffdd2296af9f9c610a16))


### Bug Fixes

* **guided-review:** refuse a guide agent's writes through the hook's decision ([eb3418b](https://github.com/sleeyax/paseo-plugins/commit/eb3418bfe6bdf6f5fc0b01448937d2f167f38941)), closes [#230](https://github.com/sleeyax/paseo-plugins/issues/230)
* **guided-review:** run review jobs through the plugin's own Paseo account ([b54083c](https://github.com/sleeyax/paseo-plugins/commit/b54083c8084e06898a33ee5874b9a5e1cba900cb)), closes [#230](https://github.com/sleeyax/paseo-plugins/issues/230)

## [0.6.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.5.0...guided-review-v0.6.0) (2026-12-17)


### Features

* adopt Paseo 0.20.3–0.21.3 (waiting workspaces in Discord, text size settings) ([73d721b](https://github.com/sleeyax/paseo-plugins/commit/73d721bb01a9817b049757f36ccb4a7207e47c79))
* **guided-review:** follow Paseo's text size settings ([afa0c22](https://github.com/sleeyax/paseo-plugins/commit/afa0c2290d130229f0bdcd0cf295e1c6f16dbf30)), closes [#224](https://github.com/sleeyax/paseo-plugins/issues/224)

## [0.5.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.4.1...guided-review-v0.5.0) (2026-12-13)


### Features

* adopt Paseo 0.18.1–0.20.2 (workspace layout, tools settings, kept worktrees, swipes, mailto links) ([b4d12b8](https://github.com/sleeyax/paseo-plugins/commit/b4d12b80465e44bc756294d5a5c7191ac5ef10bb))
* **guided-review:** open mailto links through Paseo ([d2edd6e](https://github.com/sleeyax/paseo-plugins/commit/d2edd6e0be4a0cabc56423047b5f43c4d7b3fabe)), closes [#215](https://github.com/sleeyax/paseo-plugins/issues/215)
* open guided-review and task-runner panels through the workspace layout ([a97bdef](https://github.com/sleeyax/paseo-plugins/commit/a97bdefe56d090017232edd6e2754211a83f1b9e)), closes [#212](https://github.com/sleeyax/paseo-plugins/issues/212)


### Bug Fixes

* **guided-review:** keep sideways swipes inside code blocks and tables ([54f5f82](https://github.com/sleeyax/paseo-plugins/commit/54f5f82d5a69192ac29e338e616ac33f6b040f4f)), closes [#212](https://github.com/sleeyax/paseo-plugins/issues/212)

## [0.4.1](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.4.0...guided-review-v0.4.1) (2026-12-03)


### Bug Fixes

* make the other plugins install without a local @getpaseo/client ([#213](https://github.com/sleeyax/paseo-plugins/issues/213)) ([13fc82c](https://github.com/sleeyax/paseo-plugins/commit/13fc82c2d17c30a5cd630630f153456c4a8f9528))

## [0.4.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.3.0...guided-review-v0.4.0) (2026-11-26)


### Features

* name every plugin in its manifest ([970f6ad](https://github.com/sleeyax/paseo-plugins/commit/970f6addcde7104e2b40e73e74d25d8ce0c5d20d)), closes [#180](https://github.com/sleeyax/paseo-plugins/issues/180)

## [0.3.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.2.0...guided-review-v0.3.0) (2026-11-09)


### Features

* adopt Paseo 0.13.0–0.14.0 ([5eea4f5](https://github.com/sleeyax/paseo-plugins/commit/5eea4f59141a7565c435bf808ad3a9aa13728a1c))
* **claude-tty:** deprecate the plugin and its adapter ([2a12f13](https://github.com/sleeyax/paseo-plugins/commit/2a12f13999b71ae30e25c542ece2a562a8369d2f))
* **guided-review:** default the guide agent to Paseo's claude provider ([4613cf6](https://github.com/sleeyax/paseo-plugins/commit/4613cf6ca681fe763b65493bd03ce8b5a049bb1f))


### Bug Fixes

* **guided-review:** keep asking a guide agent Paseo closed while idle ([1411e36](https://github.com/sleeyax/paseo-plugins/commit/1411e36878cd4738e3b7c8e4177e7f44069c2ee1)), closes [#168](https://github.com/sleeyax/paseo-plugins/issues/168)

## [0.2.0](https://github.com/sleeyax/paseo-plugins/compare/guided-review-v0.1.0...guided-review-v0.2.0) (2026-10-21)


### Features

* **guided-review:** Authored by me tab on the start tab ([#151](https://github.com/sleeyax/paseo-plugins/issues/151)) ([8647e29](https://github.com/sleeyax/paseo-plugins/commit/8647e2984f269f142322dcaf6cf0640696f41921))


### Bug Fixes

* **guided-review:** have the guide agent read the change with git instead of the prompt ([#141](https://github.com/sleeyax/paseo-plugins/issues/141)) ([d94fc0c](https://github.com/sleeyax/paseo-plugins/commit/d94fc0c08fa28cfa4408354eca4ba5ac5d945855))
* **guided-review:** load the review list when glab is not installed ([#153](https://github.com/sleeyax/paseo-plugins/issues/153)) ([0ce14f3](https://github.com/sleeyax/paseo-plugins/commit/0ce14f3da8f09806dc477e0ec13fba9a02964d58))
* **guided-review:** set GLAB_NO_PROMPT instead of the deprecated NO_PROMPT ([#136](https://github.com/sleeyax/paseo-plugins/issues/136)) ([3786397](https://github.com/sleeyax/paseo-plugins/commit/37863978cb20c566b57bbb5d1f936260dbda6c24))

## 0.1.0 (2026-10-07)


### Features

* **guided-review:** a Documentation group of its own ([dfddbab](https://github.com/sleeyax/paseo-plugins/commit/dfddbab5bb59f1fd94f2f9e1bd0667829c43e918))
* **guided-review:** a general draft location, an MR-level draft note on GitLab ([9f677ee](https://github.com/sleeyax/paseo-plugins/commit/9f677ee8ae1b79a8d6618ed8965fa26ecd3557d2))
* **guided-review:** a syntax theme setting for the diffs ([8caf593](https://github.com/sleeyax/paseo-plugins/commit/8caf593cf685ab5e83cf20cf86d76cf923057734))
* **guided-review:** a Tests group of its own ([e71a70a](https://github.com/sleeyax/paseo-plugins/commit/e71a70ac71ec3062d183f175867f2e302aaaf43a))
* **guided-review:** add a host setting for the glab path ([7c881e2](https://github.com/sleeyax/paseo-plugins/commit/7c881e20ae71b5d1b1e8fcbe387d2d59f401a091))
* **guided-review:** add a host setting for the guide agent's provider and model ([2421370](https://github.com/sleeyax/paseo-plugins/commit/242137051137e4481c9810182c8b1a84c719a3b4))
* **guided-review:** add the guide agent port over the Paseo SDK ([3bdab4c](https://github.com/sleeyax/paseo-plugins/commit/3bdab4cd6ee47c0ffb6a9235d8d08948b06c3a78))
* **guided-review:** add the package and its command runner ([025a18f](https://github.com/sleeyax/paseo-plugins/commit/025a18f1442b7ecf8812cce0c9b4f1ff70ef6daa))
* **guided-review:** ask about Supporting and Unsorted files ([9b8e23e](https://github.com/sleeyax/paseo-plugins/commit/9b8e23ee8cfc0f21b1f90d93c3d9b23ae9756b5b))
* **guided-review:** ask the guide agent a question from the comment box ([793e1b1](https://github.com/sleeyax/paseo-plugins/commit/793e1b1c638e912804653dbb0e150e0acad00b84))
* **guided-review:** ask the guide agent about a node or a changed file ([9101548](https://github.com/sleeyax/paseo-plugins/commit/9101548c6a5b95c0851ecfb09a4cab6ef8510b4e))
* **guided-review:** ask whether to guide a PR/MR's own work before generating ([293d9b6](https://github.com/sleeyax/paseo-plugins/commit/293d9b6a8945773899e56e3543407dff2dfa4fc6))
* **guided-review:** call the first layer Layer 1 ([be402a8](https://github.com/sleeyax/paseo-plugins/commit/be402a8775290d2799cb8f40c8478b74460751ba))
* **guided-review:** check reviews off the review list ([31e3b4c](https://github.com/sleeyax/paseo-plugins/commit/31e3b4c80cce49b82fee7999cf182f11934f084c))
* **guided-review:** choose the review list's columns and keep its filters ([e22c2bb](https://github.com/sleeyax/paseo-plugins/commit/e22c2bb85ce6e342fa610141b9fe986ec361259c))
* **guided-review:** choose which reviewer states the review list shows ([3ba8a47](https://github.com/sleeyax/paseo-plugins/commit/3ba8a47689e7901094ea47f19e90e5bdf6905da8))
* **guided-review:** classify lockfiles and generated files by path ([88bebac](https://github.com/sleeyax/paseo-plugins/commit/88bebacb23f63e7ba001c963ea3213d911786155))
* **guided-review:** collapse a card, and collapse it once it is understood ([ec1e89f](https://github.com/sleeyax/paseo-plugins/commit/ec1e89ffe4a3585fc215ef2184c6fba0972414dc))
* **guided-review:** comment on a node, and drafts grouped by node ([4ecff3d](https://github.com/sleeyax/paseo-plugins/commit/4ecff3de77218a00ed2c366abdb8a1531c7a4339))
* **guided-review:** comment on a paragraph of the guide with a long press on phones ([8a68df6](https://github.com/sleeyax/paseo-plugins/commit/8a68df6179141f0d9a922d7e33164a4960dd3cb4))
* **guided-review:** comment on lines, ranges and files from the panel ([68a387f](https://github.com/sleeyax/paseo-plugins/commit/68a387f4ef2f28abd619b86a82560e630b3d9878))
* **guided-review:** comment on text highlighted in the guide ([5f4f008](https://github.com/sleeyax/paseo-plugins/commit/5f4f0081a0d32fb384c03859745dca36213929a5))
* **guided-review:** comment on the overview without highlighting it ([cbc3fcc](https://github.com/sleeyax/paseo-plugins/commit/cbc3fcc94649ccd64713e74d244d8eea21ac7c35))
* **guided-review:** configurable effort and mode for the guide agent ([45fedd1](https://github.com/sleeyax/paseo-plugins/commit/45fedd14586f37543060ca24a5a216a8f8727b39))
* **guided-review:** count the reviews needing attention on the sidebar row ([04c21e6](https://github.com/sleeyax/paseo-plugins/commit/04c21e62c72c959be2b80cf50819781abf30e640)), closes [#114](https://github.com/sleeyax/paseo-plugins/issues/114)
* **guided-review:** create a PR workspace through the SDK ([e19906c](https://github.com/sleeyax/paseo-plugins/commit/e19906c53c78567d86511ef64f4a57df3f4d18d1))
* **guided-review:** default the guide agent to claude-tty, falling back to claude ([246d5e0](https://github.com/sleeyax/paseo-plugins/commit/246d5e0d8d97d1f28ac6f46d042e5dac93262437))
* **guided-review:** draft line, range and file comments as GitLab draft notes ([d68314f](https://github.com/sleeyax/paseo-plugins/commit/d68314ffdc122386811096bd8f901eff622617de))
* **guided-review:** draft line, range and file comments on GitHub's pending review ([ed4020c](https://github.com/sleeyax/paseo-plugins/commit/ed4020ce82f254aee0035f6465e76fd8e10093df))
* **guided-review:** drafts from the overview, with the passage they are about ([018b335](https://github.com/sleeyax/paseo-plugins/commit/018b335d547956d01bf21baa2815076191b8a055))
* **guided-review:** draw a description's Markdown in the panel ([f256995](https://github.com/sleeyax/paseo-plugins/commit/f256995eea23566f8e5469b5690738e01259469a))
* **guided-review:** draw the sidebar and navigator as flat panes ([ed7e304](https://github.com/sleeyax/paseo-plugins/commit/ed7e30414a707339d5787c0863eb32465da57305))
* **guided-review:** fast-forward a clean local branch to a PR/MR head ([06ef7aa](https://github.com/sleeyax/paseo-plugins/commit/06ef7aa1f19e7d0f7b19915144a134a9e0bdbf82))
* **guided-review:** fetch a description's images with the forge CLI's login ([0ebfd7f](https://github.com/sleeyax/paseo-plugins/commit/0ebfd7fd6167d12f2be6eb46b119bb9322eb33d3))
* **guided-review:** filter the review list by what is checked off ([dcaf898](https://github.com/sleeyax/paseo-plugins/commit/dcaf8981398cbb93263c3f2c26d0bfcd74c687bd))
* **guided-review:** find the open PR/MR for a branch on GitHub and GitLab ([0922fdd](https://github.com/sleeyax/paseo-plugins/commit/0922fdd722a70afc38745b78931bd88aa046f0a9))
* **guided-review:** Finish review step with verdicts, discard and a step report ([cfc3eb4](https://github.com/sleeyax/paseo-plugins/commit/cfc3eb44093113d005af03367aa565e353d617a9))
* **guided-review:** finish the review in the detail pane ([3426e99](https://github.com/sleeyax/paseo-plugins/commit/3426e99fe39de7fb5ba65d65041c63b6919040ab))
* **guided-review:** finish, submit and discard a review with the submit rules ([1bc64bf](https://github.com/sleeyax/paseo-plugins/commit/1bc64bf8bd6a07d94d55a947bd0373039c992fd2))
* **guided-review:** generate the guide with the guide agent ([96eada5](https://github.com/sleeyax/paseo-plugins/commit/96eada5f67cd074ad295d23377acce594f98964e))
* **guided-review:** grow comment boxes with their text ([0a8a90d](https://github.com/sleeyax/paseo-plugins/commit/0a8a90d32047ea00306ac224734f32705e569bba))
* **guided-review:** guide a workspace's branch in place, or in a PR workspace when it cannot be fast-forwarded ([29d2212](https://github.com/sleeyax/paseo-plugins/commit/29d2212509b27f74c252a47e88d8efd7a6de330f))
* **guided-review:** guide this branch's PR/MR from the Command Center and the panel ([42379d1](https://github.com/sleeyax/paseo-plugins/commit/42379d14abfce79da77055a36f215256e3fe18c8))
* **guided-review:** have each node name the hunks or lines it covers ([6e0d718](https://github.com/sleeyax/paseo-plugins/commit/6e0d71879cf28d26297a1d323611146b0f238680))
* **guided-review:** have the guide search for every use and skip trivia ([1b6c4da](https://github.com/sleeyax/paseo-plugins/commit/1b6c4daf06e1c884d95edc510cdbedd8041d0f66))
* **guided-review:** highlight Vue files in diffs ([#132](https://github.com/sleeyax/paseo-plugins/issues/132)) ([1b42c30](https://github.com/sleeyax/paseo-plugins/commit/1b42c30e4f6651aee70b2cce485425faa6904ef2))
* **guided-review:** judge each behaviour by whether a reviewer needs it ([998de59](https://github.com/sleeyax/paseo-plugins/commit/998de5978eb4ef6257f85ab8a5c22a44a9e99fcc))
* **guided-review:** jump to an entry from the guide, the drafts and the progress ([462e93d](https://github.com/sleeyax/paseo-plugins/commit/462e93d0ac92bcc30bb0719a64cf71e1c1db3034))
* **guided-review:** keep the review list's filters, sort and columns ([42553bc](https://github.com/sleeyax/paseo-plugins/commit/42553bc1bab9d11ed0e358648994be67e36642cd))
* **guided-review:** keep the review's state in a sidebar beside the guide ([6c05ae2](https://github.com/sleeyax/paseo-plugins/commit/6c05ae2728d51766afa70b7ea1aacedb9dbd00bc))
* **guided-review:** keep the reviewer's check-offs of the review list ([06a2a84](https://github.com/sleeyax/paseo-plugins/commit/06a2a8415fe9007ee1f8fe34f0b421c09b60773a))
* **guided-review:** keep the reviewer's understood marks per head SHA ([8b09369](https://github.com/sleeyax/paseo-plugins/commit/8b09369bc48c5edf5c1e76dfb2cb9aedee157993))
* **guided-review:** label a leaf concept under its title ([f49da77](https://github.com/sleeyax/paseo-plugins/commit/f49da774726c0a02d5a4e679dea832eca13a6f4f))
* **guided-review:** label each part of a node card ([d8cd547](https://github.com/sleeyax/paseo-plugins/commit/d8cd54781c8246b4e83ebdc8140c2b3efe27e875))
* **guided-review:** lay the guide out in layers with Supporting and Unsorted ([fa301ae](https://github.com/sleeyax/paseo-plugins/commit/fa301ae9c405cc750be1b8d0feb6162d18b05de2))
* **guided-review:** let a command drop variables from the daemon's environment ([5ee4665](https://github.com/sleeyax/paseo-plugins/commit/5ee466584c06d436236284b3e50cf2451736f2fa))
* **guided-review:** list the files a PR/MR's own work changes ([3d395e5](https://github.com/sleeyax/paseo-plugins/commit/3d395e54e64bfdf7980c05093762e0bd917d09ff))
* **guided-review:** list the GitHub PRs the viewer reviews ([68ab642](https://github.com/sleeyax/paseo-plugins/commit/68ab6424a0d67e25945eccacb6f2c4e402bed509))
* **guided-review:** list the GitLab MRs the viewer reviews ([35eba81](https://github.com/sleeyax/paseo-plugins/commit/35eba8104f821d9249a6f1fae2723e0fc8ab6432))
* **guided-review:** list, create, edit and delete drafts through the review service ([9659901](https://github.com/sleeyax/paseo-plugins/commit/96599012d781b6f380a2bda8013829d93a1731fc))
* **guided-review:** log a head check the forge could not answer ([0f4d750](https://github.com/sleeyax/paseo-plugins/commit/0f4d7503c929713d36194044ddd457e8b1e811c8))
* **guided-review:** mark a whole group understood from its heading ([45bc96e](https://github.com/sleeyax/paseo-plugins/commit/45bc96ea003e6e29a11567cfabb833471db293ef))
* **guided-review:** mark nodes and files understood and show progress trunk first ([8b8950d](https://github.com/sleeyax/paseo-plugins/commit/8b8950df2461c1e37d84b2517aaa83c19eff3df4))
* **guided-review:** name a file's place in the guide when asked about it as a whole ([5f3a637](https://github.com/sleeyax/paseo-plugins/commit/5f3a63797018af1df4a7ffb6501874bc48ea1dae))
* **guided-review:** name a rejected alternative only where the author's words back it ([921cd94](https://github.com/sleeyax/paseo-plugins/commit/921cd944ac58dc5a790abd2707e01f1711d54a8b))
* **guided-review:** nest a decision's alternative under it as a muted sub-bullet ([d38f6e9](https://github.com/sleeyax/paseo-plugins/commit/d38f6e99f19b737ae4e0f52b1e05f09ea90cace9))
* **guided-review:** node comments with a local draft-to-node link ([c2a2b06](https://github.com/sleeyax/paseo-plugins/commit/c2a2b061b599498d87186a2ac7f301490c1dcc69))
* **guided-review:** notice a moved head and regenerate the guide for it, carrying marks over ([17840c0](https://github.com/sleeyax/paseo-plugins/commit/17840c0043e807d94c8c0ccc32e6b6406c5cbf39))
* **guided-review:** offer "Ask about this" on each node and open the guide agent's chat ([9b3efff](https://github.com/sleeyax/paseo-plugins/commit/9b3efffd7b8533255692fe45726b3d8857254df9))
* **guided-review:** offer Suggest wording in every comment box ([e5cb268](https://github.com/sleeyax/paseo-plugins/commit/e5cb2686bedd82d1d68bc10b691525b21b630cec))
* **guided-review:** open the comment box as soon as a highlight is let go ([0f18b7f](https://github.com/sleeyax/paseo-plugins/commit/0f18b7f4b6e72c9572132bfe04e0a8af454959ac))
* **guided-review:** open the comment box under the highlighted paragraph ([a68c08e](https://github.com/sleeyax/paseo-plugins/commit/a68c08ef2744592eb196adf1916931465c9ba927))
* **guided-review:** open the Guided Review panel from a pasted URL ([8544f3e](https://github.com/sleeyax/paseo-plugins/commit/8544f3ea42d5c814e6583065ab9fd7f53c7b960e))
* **guided-review:** open the start screen from a sidebar header item ([93e6c0c](https://github.com/sleeyax/paseo-plugins/commit/93e6c0c163203ed92067724900bd1f9009416868)), closes [#114](https://github.com/sleeyax/paseo-plugins/issues/114)
* **guided-review:** parse per-file diffs into numbered hunks ([4c0b56a](https://github.com/sleeyax/paseo-plugins/commit/4c0b56a28c8f7962f2f040fe6d6cb916982d44d4))
* **guided-review:** pick a PR or MR to review from a list ([f1ca252](https://github.com/sleeyax/paseo-plugins/commit/f1ca252a8b06fda29352469fe4070e1c655a0f32))
* **guided-review:** read a GitHub pull request through gh ([8e7fb46](https://github.com/sleeyax/paseo-plugins/commit/8e7fb46296eedafb9e64a453f4d8f1de3519fae8))
* **guided-review:** read a GitLab merge request through glab ([150d02d](https://github.com/sleeyax/paseo-plugins/commit/150d02d8b0ed7ca0d7d7a2c22e46d3b5c33fd71a))
* **guided-review:** read a PR/MR's current head without reading it whole ([8acb8a7](https://github.com/sleeyax/paseo-plugins/commit/8acb8a7ffff57069f20ea392bc1f5be4e39d6526))
* **guided-review:** read a PR/MR's foreign work when its review is prepared ([1184f97](https://github.com/sleeyax/paseo-plugins/commit/1184f97ce5be26ad5c465cdb7ba138f4423cafe0))
* **guided-review:** read and fast-forward a workspace's checkout through the workspace port ([76ad3d6](https://github.com/sleeyax/paseo-plugins/commit/76ad3d689a13db7465383912009cecdfce4b7303))
* **guided-review:** read the guide one entry at a time from a navigator ([5d34fe6](https://github.com/sleeyax/paseo-plugins/commit/5d34fe629b3815e2639eba319d0605b4fca9c1eb))
* **guided-review:** read the PR/MR description for the panel ([8aa1bfc](https://github.com/sleeyax/paseo-plugins/commit/8aa1bfc752aae8d1a2147061e1babc69019d9030))
* **guided-review:** read which change requests a commit belongs to ([94e9de7](https://github.com/sleeyax/paseo-plugins/commit/94e9de755fce56798042b60900235343bf904c6d))
* **guided-review:** render the guide's inline Markdown ([22f9f98](https://github.com/sleeyax/paseo-plugins/commit/22f9f9872c87096fd26a7c6aa19877b93fd576fa))
* **guided-review:** report starts in progress and open workspaces on the review list ([cddae55](https://github.com/sleeyax/paseo-plugins/commit/cddae55494f532ef136f08da191bc9c3adc9bb81))
* **guided-review:** resize the panel's columns by dragging their edges ([65935d0](https://github.com/sleeyax/paseo-plugins/commit/65935d0947379384d369130f75a185a5c28605f2))
* **guided-review:** return each node's display-ready hunks ([af64c49](https://github.com/sleeyax/paseo-plugins/commit/af64c49ee3369ceb2f9b5680c9cdf1908ada59ec))
* **guided-review:** say how many commits were pushed since the guide ([036cc6d](https://github.com/sleeyax/paseo-plugins/commit/036cc6d433b31ab0b7530a46b589d0a892264838))
* **guided-review:** say how many reviews the list shows ([f83d96c](https://github.com/sleeyax/paseo-plugins/commit/f83d96c7064766308b4c692cc73f0df4e71be372))
* **guided-review:** serve the review list joined with local reviews ([aab7728](https://github.com/sleeyax/paseo-plugins/commit/aab772821cca05d9ba79ac1ebc23d80947a3cb01))
* **guided-review:** show a "PR updated since this guide" banner with Regenerate ([7baabe2](https://github.com/sleeyax/paseo-plugins/commit/7baabe20bd512c4db2250b3271e99f233fa82ed2))
* **guided-review:** show a decision's quote and no leaf line on node cards ([da2926b](https://github.com/sleeyax/paseo-plugins/commit/da2926ba8bdec0d2a4ce8789114e7bf9af048cfd))
* **guided-review:** show each node's hunks in the panel ([0bd60b2](https://github.com/sleeyax/paseo-plugins/commit/0bd60b2970513ae3eb89525ed382770998601b6e))
* **guided-review:** show the diff of Supporting and Unsorted files ([3dc6ae7](https://github.com/sleeyax/paseo-plugins/commit/3dc6ae7928e82c1da2f09831eaea7951a407c549))
* **guided-review:** show the forge as an icon and start only from the button ([acc914c](https://github.com/sleeyax/paseo-plugins/commit/acc914c8d1d1f3db383a08c9ebf538ee471b6309))
* **guided-review:** show the guide's layers, Supporting and Unsorted in the panel ([170176a](https://github.com/sleeyax/paseo-plugins/commit/170176ad855660bb4a41a8c32385b69d501936e1))
* **guided-review:** show the guide's overview and nodes in the panel ([9cc42ed](https://github.com/sleeyax/paseo-plugins/commit/9cc42ed7dfef8e703d18b51843e0c0cc022be4b0))
* **guided-review:** show the PR/MR description on a page of its own ([406e387](https://github.com/sleeyax/paseo-plugins/commit/406e387a81a49e65b8a6df6a3e68be15f3f509c2))
* **guided-review:** split a node's explanation into why and what it does ([632567f](https://github.com/sleeyax/paseo-plugins/commit/632567f3a180cf7f3b5cb2d279d24b8d633ffb62))
* **guided-review:** start a pasted URL from a New review dialog ([e707dea](https://github.com/sleeyax/paseo-plugins/commit/e707deae67510a6600063e232b3e2857f4a5f11a))
* **guided-review:** start a review from a GitLab MR URL ([622e883](https://github.com/sleeyax/paseo-plugins/commit/622e883fafa65fd0a34c796beefb7aa8f38c5639))
* **guided-review:** start a review from a PR URL ([fe95eee](https://github.com/sleeyax/paseo-plugins/commit/fe95eee53c11ed4596685d08c137418829cf06d5))
* **guided-review:** start a review from the sidebar ([9cc4e14](https://github.com/sleeyax/paseo-plugins/commit/9cc4e14496894f545eed97d4d718110404c5a3d8))
* **guided-review:** start reviews from the list side by side ([dc93b23](https://github.com/sleeyax/paseo-plugins/commit/dc93b230758ff682d064aa91f082b5e7bce96cf5))
* **guided-review:** start several reviews from New review ([ab66ad5](https://github.com/sleeyax/paseo-plugins/commit/ab66ad5172fd5baff9dd812f46b7a5118a56af77))
* **guided-review:** start the guided review plugin ([73051a0](https://github.com/sleeyax/paseo-plugins/commit/73051a00408373b3986e2cfde707056b9dd39645))
* **guided-review:** submit and discard a GitHub pending review through the Forge port ([d9ec2e6](https://github.com/sleeyax/paseo-plugins/commit/d9ec2e60d205bb23ae41b10abaf91db1b02c9a27))
* **guided-review:** submit and discard a GitLab review ([be08fb3](https://github.com/sleeyax/paseo-plugins/commit/be08fb3188bff79211a39771bfc0b6222622311c))
* **guided-review:** suggest a comment's wording through the review service ([5b3d0c0](https://github.com/sleeyax/paseo-plugins/commit/5b3d0c0f0e443e192882a8c0ad416a7dd873d077))
* **guided-review:** Suggest wording for a node's comment ([84ce9c4](https://github.com/sleeyax/paseo-plugins/commit/84ce9c4cc2e202a180581e60b86c4d7a78c5bceb))
* **guided-review:** suggest wording from a highlighted passage of the guide ([86f6aa3](https://github.com/sleeyax/paseo-plugins/commit/86f6aa3bca530dfdd3abfc2d690308ac2ac4be62))
* **guided-review:** switch a guide between the whole diff and the own work ([c013b0f](https://github.com/sleeyax/paseo-plugins/commit/c013b0f3b0f4262025478877fea674cc8e334fe2))
* **guided-review:** syntax highlighting in the diff views ([7763807](https://github.com/sleeyax/paseo-plugins/commit/77638071a2bd10c7153f13ef17f02a36fdc1976f))
* **guided-review:** tell another change request's commits from a PR/MR's own ([794062f](https://github.com/sleeyax/paseo-plugins/commit/794062f9dc77bcecd6810ce2f9e82babf8dad2ac))
* **guided-review:** type a question before Ask about this sends it ([c3c41cf](https://github.com/sleeyax/paseo-plugins/commit/c3c41cfb9770524eb90d2967df5eb1264f751f3f))
* **guided-review:** warn of foreign work above the guide and settle it on an Issues page ([b9dbaa5](https://github.com/sleeyax/paseo-plugins/commit/b9dbaa59a61f6b7673e8d135e384d91f3682b2cd))
* **guided-review:** warn of other change requests' commits and ask the author to fix it ([858cc90](https://github.com/sleeyax/paseo-plugins/commit/858cc9025f0a14de6bff19d51f90d7e6c767d3db))
* **guided-review:** warn rather than block a verdict when the head moved ([5339b37](https://github.com/sleeyax/paseo-plugins/commit/5339b3744813f68cba7c0d18a0ac1e008207f42b))
* **guided-review:** write a guide of a PR/MR's own work alone ([a2276e4](https://github.com/sleeyax/paseo-plugins/commit/a2276e443ac6186c235d7cbc2d90e6307ac92c32))
* **guided-review:** write node cards with less to read ([dd6fd89](https://github.com/sleeyax/paseo-plugins/commit/dd6fd897efbf43405302e201182ff5e2016238f5))


### Bug Fixes

* **guided-review:** anchor drafts at the head of the guide the panel drew ([ed1d2f1](https://github.com/sleeyax/paseo-plugins/commit/ed1d2f1b4fa2f6e83b5a318527c36ae29cf07ffc))
* **guided-review:** attribute a decision's quote to the author ([20f90e2](https://github.com/sleeyax/paseo-plugins/commit/20f90e20fdbbeb7cca7ed4f782697c8244e9e059))
* **guided-review:** blank lines between a concept's ranges leave nothing unsorted ([165ac6c](https://github.com/sleeyax/paseo-plugins/commit/165ac6ceefa13c7beaa9393a676b5e4479cdaf9f))
* **guided-review:** bundle markdown-it's standalone build ([c59028d](https://github.com/sleeyax/paseo-plugins/commit/c59028d00affcaf706f915d691f9121fd2c516f2))
* **guided-review:** clone and cut workspaces one repository at a time ([4929162](https://github.com/sleeyax/paseo-plugins/commit/4929162774fad0b57b606e47ea3b565fdeee05b3))
* **guided-review:** confirm the GitLab reviewer state after every verdict ([833bdd1](https://github.com/sleeyax/paseo-plugins/commit/833bdd12985f696ebbbab7ce7986d2a6e3dee0b5))
* **guided-review:** cover a file whose diff was withheld whole ([1dbb3d3](https://github.com/sleeyax/paseo-plugins/commit/1dbb3d3a832ff616a1187f76bc2d8dbe7d2554bc))
* **guided-review:** draw the review list only once it has been measured ([1614392](https://github.com/sleeyax/paseo-plugins/commit/1614392adf2ab3d8efc9023644d9ae537bf55ca3))
* **guided-review:** keep a hidden tab's layout while it is hidden ([a1ef777](https://github.com/sleeyax/paseo-plugins/commit/a1ef777a7b8139fdfad2978704de1e85b50e2f46))
* **guided-review:** keep the inline comment box out of the highlight ([4c133c4](https://github.com/sleeyax/paseo-plugins/commit/4c133c4c5e20587dd37b72c6161a29f36b4b32f8))
* **guided-review:** keep the review list's cells readable as columns are added ([36328d4](https://github.com/sleeyax/paseo-plugins/commit/36328d4dc38eaad29c16980a58e4812727adbfbd))
* **guided-review:** list only the reviewed PRs the viewer was asked to review ([5b46856](https://github.com/sleeyax/paseo-plugins/commit/5b46856c9785a413801bca5c4d47a5244deb0558))
* **guided-review:** measure the panel on one element whatever its layout ([5ce283c](https://github.com/sleeyax/paseo-plugins/commit/5ce283cf545bac5162dec0015a4133b0e81676fd))
* **guided-review:** no length limit on highlighted text ([84f09b7](https://github.com/sleeyax/paseo-plugins/commit/84f09b7a842660ee3443694c1794cc6d1048f110))
* **guided-review:** open links in the reviewer's browser, not inside Paseo ([d539d69](https://github.com/sleeyax/paseo-plugins/commit/d539d698415a74efb72019e5d11f4c0427993144))
* **guided-review:** open the panel from a review workspace's header ([35b8601](https://github.com/sleeyax/paseo-plugins/commit/35b8601ea36f91c2b4eda1d5f270c7b318603780))
* **guided-review:** post GitHub's general comments as comments of their own ([e9a3b7d](https://github.com/sleeyax/paseo-plugins/commit/e9a3b7d18aa6811aee601bad4bd7b14f58826cad))
* **guided-review:** put a concept card's comment links under its diff ([6fc6407](https://github.com/sleeyax/paseo-plugins/commit/6fc6407fddd642177e8d5e3701c613fe7dc8e372))
* **guided-review:** send the native output schema only to Codex and OpenCode ([6a87a34](https://github.com/sleeyax/paseo-plugins/commit/6a87a34eb7ac5eebd6994e8b1b72d9a0440ec512))
* **guided-review:** show every uncovered hunk, and keep set-aside files out of nodes ([2de4f44](https://github.com/sleeyax/paseo-plugins/commit/2de4f44eea6d3b02edd9158125be176e8baf6f19))
* **guided-review:** stop pointing a gone guide agent at a regenerate the panel lacks ([03c744b](https://github.com/sleeyax/paseo-plugins/commit/03c744b40ebd1af5466d2a4a8682c8848d54a168))
* **guided-review:** widen the review panel on desktop ([add09bd](https://github.com/sleeyax/paseo-plugins/commit/add09bd49c41612c4cf7a4ec6b4ade77f6d13f39))
* **guided-review:** word suggestions at the head of the guide the panel drew ([e5caa48](https://github.com/sleeyax/paseo-plugins/commit/e5caa488a5ed553daba461bbf94d9b3c44673357))

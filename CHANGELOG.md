# Changelog

## [0.4.2](https://github.com/Foodstream-tv/etchebest/compare/v0.4.1...v0.4.2) (2026-12-21)


### Corrections

* **db:** fail on a database that cannot be reached, size the pool ([#490](https://github.com/Foodstream-tv/etchebest/issues/490)) ([04c22b9](https://github.com/Foodstream-tv/etchebest/commit/04c22b945a386ed4706149b2f367b8151e2fdfdf))
* **live:** end the lives whose host never connected ([#489](https://github.com/Foodstream-tv/etchebest/issues/489)) ([0f2a35e](https://github.com/Foodstream-tv/etchebest/commit/0f2a35eacac5d9972038f35a8da2f96c65683487))
* **scrape:** require a signed-in user and limit the recipe import ([#493](https://github.com/Foodstream-tv/etchebest/issues/493)) ([daf6b8f](https://github.com/Foodstream-tv/etchebest/commit/daf6b8f2de9d12067bb584091cffd42f789a51f2))


### Performances

* **chat:** index the chat of a room, return a window and the new messages ([#491](https://github.com/Foodstream-tv/etchebest/issues/491)) ([2af5121](https://github.com/Foodstream-tv/etchebest/commit/2af51216553bf02b7529d79a576f88f493dcb2cf))

## [0.4.1](https://github.com/Foodstream-tv/etchebest/compare/v0.4.0...v0.4.1) (2026-12-18)


### Corrections

* **auth:** always ask which Google account to use, forget it on sign-out ([#483](https://github.com/Foodstream-tv/etchebest/issues/483)) ([87d8f82](https://github.com/Foodstream-tv/etchebest/commit/87d8f82eb7b3fdf34a6eb5b9923feb7e37a97111))
* **web:** give the delete-account Cancel button a dark background ([#482](https://github.com/Foodstream-tv/etchebest/issues/482)) ([9e80c87](https://github.com/Foodstream-tv/etchebest/commit/9e80c87e02cef69e72ef353249dba538cb1e594c))
* **web:** use the Foodstream cloche as favicon instead of Next's default ([#480](https://github.com/Foodstream-tv/etchebest/issues/480)) ([3770557](https://github.com/Foodstream-tv/etchebest/commit/3770557cab1347b64725ae9dfe6d33f38f603ba3))

## [0.4.0](https://github.com/Foodstream-tv/etchebest/compare/v0.3.0...v0.4.0) (2026-12-16)


### Nouveautés

* **mobile:** rename the app id to live.foodstream.app ([#478](https://github.com/Foodstream-tv/etchebest/issues/478)) ([15ded7b](https://github.com/Foodstream-tv/etchebest/commit/15ded7b9fd62685562cd076f2184fab92a67305f))

## [0.3.0](https://github.com/Foodstream-tv/etchebest/compare/v0.2.0...v0.3.0) (2026-12-16)


### Nouveautés

* **api:** per-account limits, server timeouts and content-checked uploads ([#462](https://github.com/Foodstream-tv/etchebest/issues/462)) ([387ede5](https://github.com/Foodstream-tv/etchebest/commit/387ede58975ba095aaa59ce5e93876e61be99131))
* **auth:** rate limit the sign-in, registration, code and reset routes ([#449](https://github.com/Foodstream-tv/etchebest/issues/449)) ([090a25b](https://github.com/Foodstream-tv/etchebest/commit/090a25b1313adf23f12aee8c13dc368f89a92733))
* **deploy:** rate limit the auth routes in nginx as well ([#461](https://github.com/Foodstream-tv/etchebest/issues/461)) ([9ba5ae5](https://github.com/Foodstream-tv/etchebest/commit/9ba5ae5157d7111543e24875b0ebb3e6fa2004b0))
* **hls:** renditions have the size of their rung, whatever the source ([#398](https://github.com/Foodstream-tv/etchebest/issues/398)) ([cde8c12](https://github.com/Foodstream-tv/etchebest/commit/cde8c128aba1f4fd431169b01f8335ad0094f793))
* **live:** check a new live, one active live per user, conflict names it ([#469](https://github.com/Foodstream-tv/etchebest/issues/469)) ([1f5f743](https://github.com/Foodstream-tv/etchebest/commit/1f5f74374a9d50353627d364d8f89fd06736d39b))
* **live:** sliding-window live playlist, whitelisted HLS serving, SDP out of the served tree, orphan janitor ([#390](https://github.com/Foodstream-tv/etchebest/issues/390)) ([27f60e8](https://github.com/Foodstream-tv/etchebest/commit/27f60e8a11be4e2dca62852f8593473b7c58b462)), refs [#234](https://github.com/Foodstream-tv/etchebest/issues/234)
* **mobile:** upgrade to Expo SDK 58 and align the app with the web front ([#473](https://github.com/Foodstream-tv/etchebest/issues/473)) ([bf724a8](https://github.com/Foodstream-tv/etchebest/commit/bf724a84c768a2846bbd22693744294f15f5fcd5))
* **replays:** newest first, dates on cards, a recently added row and load more ([#393](https://github.com/Foodstream-tv/etchebest/issues/393)) ([e8c99d3](https://github.com/Foodstream-tv/etchebest/commit/e8c99d38784bf4d7110709ee68722ff291b010f0))
* **server:** end the running lives on SIGTERM, then exit 0 ([#413](https://github.com/Foodstream-tv/etchebest/issues/413)) ([696af45](https://github.com/Foodstream-tv/etchebest/commit/696af4595e35750a813d9b707073819f6c233240))
* **web:** a running live invites to cook with the chef; the live player behind a switch ([#415](https://github.com/Foodstream-tv/etchebest/issues/415)) ([d28b3fa](https://github.com/Foodstream-tv/etchebest/commit/d28b3fad8a08d9d25daf061da863b79c0080aa67))
* **web:** account menu under the avatar ([#468](https://github.com/Foodstream-tv/etchebest/issues/468)) ([b3fd4a4](https://github.com/Foodstream-tv/etchebest/commit/b3fd4a424cacf374b36b6120999abe400cacc2c1))
* **web:** add a bottom navigation bar on phones ([166d1ba](https://github.com/Foodstream-tv/etchebest/commit/166d1baf966f9b1e292edcbbd8b8a2c28f65952b))
* **web:** add a search on phones ([#448](https://github.com/Foodstream-tv/etchebest/issues/448)) ([5679615](https://github.com/Foodstream-tv/etchebest/commit/56796153935ae639d0cc84c9b1bd561e9d6739ea))
* **web:** add cookieless landing page view, UTM and CTA click tracking ([31db564](https://github.com/Foodstream-tv/etchebest/commit/31db56408c25905740f3c9ed7277cac4eecfaa0f))
* **web:** add cookieless landing page view, UTM and CTA click tracking ([ce9d0bc](https://github.com/Foodstream-tv/etchebest/commit/ce9d0bce377c49df1aca27a4cf89b90da5d4a6c9))


### Corrections

* **api:** bound request bodies, buffered ICE candidates and chat messages ([#426](https://github.com/Foodstream-tv/etchebest/issues/426)) ([04f5f07](https://github.com/Foodstream-tv/etchebest/commit/04f5f07d812ee4f4c93b5a068b85660e512c5b5e))
* **api:** keep drafts and withdrawn replays out of the public lists ([#430](https://github.com/Foodstream-tv/etchebest/issues/430)) ([bf55b47](https://github.com/Foodstream-tv/etchebest/commit/bf55b47da3eb7d6ff3788a3f159aa99007498673))
* **auth:** end the sessions issued before a password change or reset ([#429](https://github.com/Foodstream-tv/etchebest/issues/429)) ([6d2e87d](https://github.com/Foodstream-tv/etchebest/commit/6d2e87dc6f03eeb17107c57cd857a790477afa31))
* **auth:** send a rate-limited or failed Google callback back to the app ([#460](https://github.com/Foodstream-tv/etchebest/issues/460)) ([dbbe0ef](https://github.com/Foodstream-tv/etchebest/commit/dbbe0ef58eb2106868d02a5807e27d685006ae29))
* **auth:** tighten the account verification endpoint ([#427](https://github.com/Foodstream-tv/etchebest/issues/427)) ([c3684bd](https://github.com/Foodstream-tv/etchebest/commit/c3684bd76cd7787499e847883709d4ad1e1bf050))
* **auth:** verify the Google token of the mobile sign-in ([#425](https://github.com/Foodstream-tv/etchebest/issues/425)) ([280708f](https://github.com/Foodstream-tv/etchebest/commit/280708fbc76c45cc45aff3d05ab84dce344cdf52))
* **deps:** patch the Go standard library and the analytics lint tools ([#471](https://github.com/Foodstream-tv/etchebest/issues/471)) ([718d32d](https://github.com/Foodstream-tv/etchebest/commit/718d32d480588c1a42c332d21e9c106745a18bd1))
* **hls:** check that a served live file is inside the live tree ([#399](https://github.com/Foodstream-tv/etchebest/issues/399)) ([b6f21fb](https://github.com/Foodstream-tv/etchebest/commit/b6f21fb98b669bdf87923e3729c81dd57d165a91))
* **hls:** filter the audio inside the graph so FFmpeg 9 records lives ([#475](https://github.com/Foodstream-tv/etchebest/issues/475)) ([8c482b5](https://github.com/Foodstream-tv/etchebest/commit/8c482b550ae28f954af66db3c7693608329daa10))
* **hls:** no false error while FFmpeg has not written the master playlist yet ([#414](https://github.com/Foodstream-tv/etchebest/issues/414)) ([0d9f97c](https://github.com/Foodstream-tv/etchebest/commit/0d9f97cef277486407e8faf6cb395c1a3f3a8eec))
* **hls:** reject ".." in a requested live path, the check CodeQL recognizes ([#403](https://github.com/Foodstream-tv/etchebest/issues/403)) ([a5c5a50](https://github.com/Foodstream-tv/etchebest/commit/a5c5a509418bef27ed721d76f31b5d2c7f5cfffc))
* **live:** end a live outside the global lock ([#405](https://github.com/Foodstream-tv/etchebest/issues/405)) ([4a52e5f](https://github.com/Foodstream-tv/etchebest/commit/4a52e5f02edb1fc4da8e2e3a1e34924eae512830))
* **live:** frozen first seconds, slow and lossy end of live, empty studio while ending ([#392](https://github.com/Foodstream-tv/etchebest/issues/392)) ([1a6ff08](https://github.com/Foodstream-tv/etchebest/commit/1a6ff08fc03fb0da854a18b61efa54d89f8df966))
* **live:** reconcile lives on boot and end a live whose host does not come back ([#404](https://github.com/Foodstream-tv/etchebest/issues/404)) ([67568f4](https://github.com/Foodstream-tv/etchebest/commit/67568f48e11635a748f539bce9ac615afd74e29d))
* **mobile:** default Studio slot is never refused near the hour ([#401](https://github.com/Foodstream-tv/etchebest/issues/401)) ([bac2fd6](https://github.com/Foodstream-tv/etchebest/commit/bac2fd65490de2e9e884d6134162817c52ffe984))
* **mobile:** default the Google web client to the project's own client ([#428](https://github.com/Foodstream-tv/etchebest/issues/428)) ([b196084](https://github.com/Foodstream-tv/etchebest/commit/b196084d4e687993f152ca3c49b8293f6fcf945b))
* **mobile:** patch vulnerable and deprecated npm dependencies ([#470](https://github.com/Foodstream-tv/etchebest/issues/470)) ([b9b63f4](https://github.com/Foodstream-tv/etchebest/commit/b9b63f4c8ddb6a8d291121444b9a7dc3332ac218))
* **replay:** do not publish a replay whose master lists no rendition ([#408](https://github.com/Foodstream-tv/etchebest/issues/408)) ([194a834](https://github.com/Foodstream-tv/etchebest/commit/194a834a75cf565991a4f6043c7bab1818170116))
* **replay:** serve replays only while published, keep their real duration ([8474574](https://github.com/Foodstream-tv/etchebest/commit/8474574f84cb51168ed8cccdea74f548e0a200a9))
* **replay:** serve replays only while published, keep their real duration ([d4548f1](https://github.com/Foodstream-tv/etchebest/commit/d4548f185f7cfcbd07a4825137f37ffa14aa2f64))
* **web:** do not refetch the activities when the language changes ([41a9ce3](https://github.com/Foodstream-tv/etchebest/commit/41a9ce39437c23bec63272510dd9ac14f7829e72))
* **web:** drop the dropdown arrow from the profile button ([#467](https://github.com/Foodstream-tv/etchebest/issues/467)) ([ce19422](https://github.com/Foodstream-tv/etchebest/commit/ce194228b9a6f540b478eaedb6ecc2017470e4ad))
* **web:** give every grid a one-column base so wide content cannot widen it ([fe4a7c4](https://github.com/Foodstream-tv/etchebest/commit/fe4a7c48ee647eb57806d6aaf46fb4d8e0379197))
* **web:** give the reminder and the Studio hint chips 44px targets, and three lines of message ([64a91b8](https://github.com/Foodstream-tv/etchebest/commit/64a91b80e9ab6e9c13829dab38152571a0e4f4ca))
* **web:** keep form fields at 16px on phones so iOS does not zoom into them ([a34d1bd](https://github.com/Foodstream-tv/etchebest/commit/a34d1bdedb6590cfbbaa126becc032af33511732))
* **web:** keep notifications off the live reminder, no calendar export without a date ([#465](https://github.com/Foodstream-tv/etchebest/issues/465)) ([2356216](https://github.com/Foodstream-tv/etchebest/commit/23562167da5b8cdf927afc6327484a4c354bb453))
* **web:** keep the chosen theme when the browser darkens pages by itself ([#466](https://github.com/Foodstream-tv/etchebest/issues/466)) ([533b7de](https://github.com/Foodstream-tv/etchebest/commit/533b7dee420ed321c4b676696f580f544163e2bf))
* **web:** make the scheduled-live reminder compact on phones ([#464](https://github.com/Foodstream-tv/etchebest/issues/464)) ([82c9790](https://github.com/Foodstream-tv/etchebest/commit/82c97908b3be621f44b087ed3f992e65558b3703))
* **web:** make the scheduled-live reminder fit a phone and stay under the dialogs ([9babb80](https://github.com/Foodstream-tv/etchebest/commit/9babb8062ee7bcfc25753d38dc3d29a53f58251f))
* **web:** make the small controls at least 44px to tap on phones ([982f2cf](https://github.com/Foodstream-tv/etchebest/commit/982f2cf2c7ec39a2c67857b4fbba025fdd8c2458))
* **web:** make the status filter of the Lives page fit a phone ([b42fcfa](https://github.com/Foodstream-tv/etchebest/commit/b42fcfad27ea4f78f4d0eb3329f3fc7b3a5a9cb4))
* **web:** make the web app usable on a phone ([090a2ad](https://github.com/Foodstream-tv/etchebest/commit/090a2ad4d98e93ddd1ae35acdd2782c1080ec6df))
* **web:** phone polish, a floating theme switch and an icon-only accessibility button ([#463](https://github.com/Foodstream-tv/etchebest/issues/463)) ([47fdd1b](https://github.com/Foodstream-tv/etchebest/commit/47fdd1b30d1b46c6bc2ea1f337f3bf23fcd87044))
* **web:** prevent premature remote stream removal and random WebRTC d… ([5f5a1e9](https://github.com/Foodstream-tv/etchebest/commit/5f5a1e9008e117b5601713a0ff1154b5e6030329))
* **web:** prevent premature remote stream removal and random WebRTC disconnects ([8df62de](https://github.com/Foodstream-tv/etchebest/commit/8df62deba83c0c92365a89d798edb4e674fddf0e))
* **web:** raise the 11px texts to 12px ([3d5db8f](https://github.com/Foodstream-tv/etchebest/commit/3d5db8f7b5417d57edb5789493b09bfad60f5cf5))
* **web:** read the gap of the Lives carousel from the row ([52ef579](https://github.com/Foodstream-tv/etchebest/commit/52ef57910a5fb9fd3da35438297159634817bf83))
* **web:** restore the session from a valid cookie and clear a refused one ([#391](https://github.com/Foodstream-tv/etchebest/issues/391)) ([996c70c](https://github.com/Foodstream-tv/etchebest/commit/996c70cb615095e0ae8637cafead54a26e11b167))
* **webrtc:** hold renegotiations until the answer to a join is sent ([#407](https://github.com/Foodstream-tv/etchebest/issues/407)) ([c05470d](https://github.com/Foodstream-tv/etchebest/commit/c05470da37f175fa2f504dfc022931616d767c3b))
* **web:** size the live cards of the Lives page to the screen ([e135b84](https://github.com/Foodstream-tv/etchebest/commit/e135b84ed6a066f0e0dfca77fc8acd3bc4a4580d))
* **web:** take the closed cart drawer out of reach of the keyboard and screen readers ([534f3f0](https://github.com/Foodstream-tv/etchebest/commit/534f3f0afdfd758226ec503cc1d391469a7b6638))
* **web:** translate the UI strings that were left in French ([ff2cb70](https://github.com/Foodstream-tv/etchebest/commit/ff2cb701fa05919600eb7af7fa837eea6856aa0c))


### Performances

* **web:** compress the heavy images of the web front ([#422](https://github.com/Foodstream-tv/etchebest/issues/422)) ([dbd562c](https://github.com/Foodstream-tv/etchebest/commit/dbd562c60ba4d35776909df0a007a73736ae8d1b))


### Refactorisation

* **room:** fix the SonarQube warnings of room.go ([#406](https://github.com/Foodstream-tv/etchebest/issues/406)) ([32cb27a](https://github.com/Foodstream-tv/etchebest/commit/32cb27a2bca83a7ab38aecddfcca75b1d4e21bfa))
* **web:** reuse the existing keys for Back, Live and the viewer count ([15f0a27](https://github.com/Foodstream-tv/etchebest/commit/15f0a2710a7b42dae06814d560d8ef38541a4db7))


### Documentation

* contributor guide for the private backlog, and ignore every local env file ([#424](https://github.com/Foodstream-tv/etchebest/issues/424)) ([594306e](https://github.com/Foodstream-tv/etchebest/commit/594306e5659c20ef793fc12486d8cbc67024ae58))
* **readme:** drop the pointer to the open production issues ([#423](https://github.com/Foodstream-tv/etchebest/issues/423)) ([f930d36](https://github.com/Foodstream-tv/etchebest/commit/f930d36f1c91953198a8f5fbde581098a5a0a607))

## [0.2.0](https://github.com/Foodstream-tv/etchebest/compare/v0.1.2...v0.2.0) (2026-11-04)


### Nouveautés

* **mobile:** studio form in steps with progress, motion and utensils ([#343](https://github.com/Foodstream-tv/etchebest/issues/343)) ([7973c94](https://github.com/Foodstream-tv/etchebest/commit/7973c94f52bd1f46a391933d90c95b3e3bd14863))

## [0.1.2](https://github.com/Foodstream-tv/etchebest/compare/v0.1.1...v0.1.2) (2026-10-25)


### Corrections

* **security:** chemins HLS limités au dossier de la room, texte utilisateur nettoyé dans les e-mails ([#373](https://github.com/Foodstream-tv/etchebest/issues/373)) ([16f2e53](https://github.com/Foodstream-tv/etchebest/commit/16f2e533f45f652ecce8f94e3516bd3c29ff17b1))

## [0.1.1](https://github.com/Foodstream-tv/etchebest/compare/v0.1.0...v0.1.1) (2026-10-25)


### Corrections

* **backend:** image Docker en Go 1.26, et build des images Docker en CI ([#372](https://github.com/Foodstream-tv/etchebest/issues/372)) ([eb5b5a2](https://github.com/Foodstream-tv/etchebest/commit/eb5b5a2f497ba773a51483f3f0862d35948bd93a))
* **web:** un seul gestionnaire de paquets (npm), Next 16.4.3 dans l'image Docker ([#370](https://github.com/Foodstream-tv/etchebest/issues/370)) ([5393a90](https://github.com/Foodstream-tv/etchebest/commit/5393a9002ce6fdcb9add2df7e7ca59f6fdfdb284))

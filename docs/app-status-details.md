# App status details

Context moved out of the status headlines on September 7, 2026. These are the existing compatibility reports and source links, preserved without a new compatibility review. A shorter headline does not change the reported status or resolve an outstanding verification gap.

## riscv-gnu-toolchain

🔶 Stable release verification needed; the RISC-V Homebrew tap provides an Apple Silicon Sequoia bottle built from main

[Package Evidence](https://github.com/riscv-software-src/homebrew-riscv/blob/43d32b832376b455a165bf91e41a2be22fabfe4d/riscv-gnu-toolchain.rb) [Installation](https://github.com/riscv-software-src/homebrew-riscv) [Discussion](https://github.com/ThatGuySam/doesitarm/issues/117)

## Tomcat

🔶 Runtime verification needed with an Apple Silicon native JDK; Tomcat 10.1 requires Java 11 or later

[Setup](https://tomcat.apache.org/tomcat-10.1-doc/setup.html) [Homebrew Package](https://formulae.brew.sh/formula/tomcat) [Discussion](https://github.com/ThatGuySam/doesitarm/issues/209)

## Unreal Engine

✅ Yes, Native Apple Silicon Support for the editor as of v5.2 via the Epic Games Launcher universal binary; plugin and rendering feature support varies

[Release Notes](https://www.unrealengine.com/tech-blog/unreal-engine-5-2-brings-native-support-for-apple-silicon-and-other-developments-for-macos)

## Gurobi Optimizer

✅ Yes, Native Apple Silicon Support as of v9.1; gurobipy requires a supported ARM64 Python version, and native MATLAB integration requires Gurobi 11 or later with MATLAB R2023b or later

[Python Support](https://support.gurobi.com/hc/en-us/articles/4409801941521) [MATLAB Support](https://support.gurobi.com/hc/en-us/articles/11243691152785)

## IBM ILOG CPLEX Optimization Studio

✅ Yes, Native Apple Silicon Support as of v22.1.1 using the macOS ARM64 distribution; Python interfaces must match the runtime architecture

[Release Announcement](https://community.ibm.com/community/user/discussion/cplex-optimization-studio-2211-is-available)

## MOSEK

✅ Yes, Native Apple Silicon Support in v11 using the osxaarch64 package; MATLAB integration requires native MATLAB R2023b or later

[Official FAQ](https://docs.mosek.com/11.2/faq.pdf)

## eqMac

✅ Yes, Native Apple Silicon binary, works well as of v0.3.7, Rosetta 2 lacks performance

[Tracked Issue](https://github.com/bitgapp/eqMac/issues/413)

## Universal Audio Software

Universal Audio lists UAD Software as native on Apple Silicon. The driver for
UAD-2 hardware such as Apollo, Satellite and UAD-2 PCIe cards requires Reduced
Security in macOS Recovery and approval of the system extension. Volt and other
devices that do not use UAD-2 do not require that setup. Check the compatibility
matrix for FireWire models and legacy plug-ins.

[UA native compatibility](https://help.uaudio.com/hc/en-us/articles/9314999013652-Native-Apple-Silicon-Compatibility) · [UAD-2 installation guide](https://help.uaudio.com/hc/en-us/articles/360057137692-Apple-Silicon-Compatibility-with-Universal-Audio-Products)

## rekordbox

The official macOS 7.2.20 installer contains a universal rekordbox executable.
The 6.8.8 installer contains an Intel executable that uses Rosetta 2 on Apple
Silicon. AlphaTheta announced native support in the 7.0 beta. The first stable
native build is unverified. Check AlphaTheta’s device list for your controller
and the download page for current macOS requirements.

[v7.2.20 macOS installer](https://cdn.rekordbox.com/files/20261119142403/Install_rekordbox_7_2_20.pkg_.zip) · [v6 download archive](https://rekordbox.com/en/support/faq/v6/#faq-q600141) · [v7 beta notes](https://rekordbox.com/en/2024/02/rekordbox-ver-7-beta/) · [Compatible DJ units](https://rekordbox.com/en/support/link/) · [macOS requirements](https://rekordbox.com/en/download/#system)

## Folx

✳️ Runs via Rosetta 2 translation with native support not reported to be in development

[Verification](https://github.com/ThatGuySam/doesitarm/issues/665#issue-899016989)

## Nisus Writer Express

✅ Yes, Full Native Apple Silicon Support as of v3.2 (some file conversion helpers run in Rosetta)

[Release notes](https://www.nisus.com/pro//whatsnew.php)

## Nisus Writer Pro

✅ Yes, Full Native Apple Silicon Support as of v3.2 (some file conversion helpers run in Rosetta)

[Release notes](https://www.nisus.com/pro//whatsnew.php)

## WhatsApp

✅ The current Mac release (2.27.1.19) contains native Apple Silicon code. Version 2.2049.10 ran via Rosetta 2, and native support arrived in beta before the regular release.

[Official Download](https://www.whatsapp.com/download/) [Beta Report](https://github.com/ThatGuySam/doesitarm/issues/956) [Native Report](https://github.com/ThatGuySam/doesitarm/issues/1027)

## GTKWave

✅ Runs natively when installed from the community Homebrew tap or built from source; the old prebuilt SourceForge bundle (3.3.107) is Intel-only and the maintainers say it is not compatible with current macOS. The project's install guide points Mac users to the tap or a source build, and users in the upstream discussion report running it on M1 Macs that way. One 2023 report says waveforms only displayed correctly on an external screen on Apple Silicon laptops.

[Install Guide](https://gtkwave.github.io/gtkwave/install/mac.html) [Discussion](https://github.com/gtkwave/gtkwave/issues/250) [Homebrew Tap](https://github.com/randomplum/homebrew-gtkwave/blob/main/gtkwave.rb)

## Solstice

✅ Native Apple Silicon client since v6.3.3. Mersive removed the Room Camera + Mic option from it, and Solstice video conferencing is no longer supported natively on Apple Silicon or Intel Macs. Version 6.3 was the final client built for Intel Macs and video conferencing.

[Release Notes](https://documentation.mersive.com/en/solstice/solstice-release-notes.html)

## CamTwist

✳️ CamTwist 3.4.3 is Intel-only, including its virtual camera plug-in, and runs via Rosetta 2. From macOS Sonoma 14.1, cameras that use the legacy plug-in architecture are unavailable by default, and a user reports CamTwist stopped appearing as a camera after that update. Apple documents a Recovery-mode Terminal command, `system-override legacy-camera-plugins-without-sw-camera-indication=on`, that restores legacy camera plug-ins; with it on, the menu-bar camera indicator does not appear for those cameras.

[Evidence](https://www.kotobato.jp/articles/tips/web-cam-trouble-caused-by-mmhmm.html) [Apple Support](https://support.apple.com/en-us/108387)

## Insomnia Designer

✳️ Insomnia Designer ran via Rosetta 2 on Apple Silicon. Kong merged Insomnia Designer and Insomnia Core into a single app, Insomnia, in 2021.1.0 (March 2, 2021), so there is no longer a separate Designer app. Insomnia itself runs natively on Apple Silicon from 2022.1.0; see the Insomnia Core listing.

[Changelog](https://insomnia.rest/changelog) [Rosetta Report](https://github.com/ThatGuySam/doesitarm/issues/456#issuecomment-748260642)

## Finale Music

✅ Finale v27.2 installed as a universal binary and ran natively on Apple Silicon; earlier versions needed Rosetta 2. MakeMusic ended Finale development on August 26, 2024, and the product is no longer updated or sold.

[What's New in 27.2](https://usermanuals.finalemusic.com/FinaleMac/Content/Finale/What_s_new.htm) [Discontinuation Notice](https://www.makemusic.com/press-room/press-releases-2024/makemusic-sunsets-finale/)

## Natron

🔶 The latest stable release, Natron 2.5.0, ships macOS builds for x86_64 (and a legacy i386/x86_64 build) only. An arm64 macOS build exists only in the 2.6 prerelease. Whether 2.5.0 runs correctly under Rosetta 2 has not been confirmed here. The scan listing that reported Natron 2.5.0 as native does not match the official 2.5.0 downloads.

[Release 2.5.0](https://github.com/NatronGitHub/Natron/releases/tag/v2.5.0) [2.6 Alpha](https://github.com/NatronGitHub/Natron/releases/tag/v2.6.0-alpha1) [Apple Silicon Issue](https://github.com/NatronGitHub/Natron/issues/607)

## Skype

🚫 Microsoft retired Skype in May 2025 and directs users to Microsoft Teams. Later Skype for Mac builds were reported native in this site's scans, but the app is no longer available or supported.

[Retirement Notice](https://support.microsoft.com/en-us/skype/skype-is-retiring-in-may-2025-what-you-need-to-know-2a7d2501-427f-485e-8be0-2068a9f90472)

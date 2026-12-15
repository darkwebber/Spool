import AVFoundation
import AppKit
import SwiftUI

private let ink = Color(red: 0.14, green: 0.135, blue: 0.125)
private let subtle = Color(red: 0.39, green: 0.375, blue: 0.34)
private let cream = Color(red: 1, green: 0.995, blue: 0.966)
private let edge = Color.black.opacity(0.12)
private let accent = Color(red: 0.89, green: 0.235, blue: 0.04)
private let mono = Font.system(size: 10, weight: .semibold, design: .monospaced)
private func durationLabel(_ m: Int) -> String {
  m < 60 ? "\(m) min" : m == 60 ? "1 hour" : "\(m/60) hours"
}

struct Mark: View {
  var body: some View {
    ZStack {
      ForEach(-1..<2) { i in
        Ellipse().stroke(orange, lineWidth: 2.5).frame(width: 12, height: 26).offset(
          x: CGFloat(i) * 6)
      }
    }.rotationEffect(.degrees(-32)).frame(width: 30, height: 30)
  }
}

private struct KeyStyle: ButtonStyle {
  var dark = false
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .foregroundStyle(dark ? cream : ink)
      .background(
        LinearGradient(
          colors: dark ? [Color(white: 0.225), Color(white: 0.115)] : [cream, paper],
          startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: 11)
      )
      .overlay(RoundedRectangle(cornerRadius: 11).stroke(edge, lineWidth: 1))
      .shadow(color: .black.opacity(configuration.isPressed ? 0 : 0.15), radius: 1, y: 2)
      .offset(y: configuration.isPressed ? 1 : 0)
  }
}
private struct Platter: View {
  let angle: Double
  var body: some View {
    ZStack {
      Circle().fill(.black).shadow(color: .black, radius: 3, y: 3)
      ForEach(0..<8) { i in
        Circle().stroke(Color(red: 0.29, green: 0.20, blue: 0.16), lineWidth: 0.65).padding(
          CGFloat(i) * 2 + 9)
      }
      Canvas { g, size in
        let r = size.width / 2
        g.translateBy(x: r, y: r)
        var shape = Path(ellipseIn: CGRect(x: -r, y: -r, width: r * 2, height: r * 2))
        for i in 0..<6 {
          let a = angle + Double(i) * Double.pi / 3
          let d = r * 0.46
          shape.addEllipse(
            in: CGRect(
              x: cos(a) * r * 0.6 - d / 2, y: sin(a) * r * 0.6 - d / 2, width: d, height: d))
        }
        let silver: [Color] = [
          .white, Color(white: 0.63), cream, Color(white: 0.52), cream, Color(white: 0.74), .white,
        ]
        g.fill(
          shape, with: .conicGradient(Gradient(colors: silver), center: .zero, angle: .degrees(32)),
          style: FillStyle(eoFill: true))
        g.stroke(shape, with: .color(.white.opacity(0.55)), lineWidth: 0.65)
      }.padding(3)
      Circle().stroke(cream.opacity(0.56), lineWidth: 0.7).padding(1)
      Circle().fill(ink).frame(width: 14, height: 14).overlay(Circle().stroke(.black, lineWidth: 2))
        .shadow(radius: 2)
      Circle().fill(.gray).frame(width: 4, height: 4)
    }.frame(width: 62, height: 62)
  }
}
private struct Machine: View {
  @ObservedObject var deck: Deck
  @Environment(\.accessibilityReduceMotion) var reduce
  var body: some View {
    VStack(spacing: 7) {
      HStack(spacing: 8) {
        Circle().fill(ink.opacity(0.6)).frame(width: 6, height: 6)
        Text("SP–02  /  OFFICE RECORDER").tracking(0.9)
        Spacer()
        ForEach(0..<9) { _ in
          Rectangle().fill(ink.opacity(0.68)).frame(width: 3, height: 8).rotationEffect(
            .degrees(18)
          ).padding(.horizontal, -1)
        }
        Circle().fill(ink.opacity(0.6)).frame(width: 6, height: 6)
      }.font(mono).foregroundStyle(ink).padding(.horizontal, 3)
      HStack(spacing: 0) {
        TimelineView(.animation(minimumInterval: 1 / 24, paused: reduce || !deck.live)) { ctx in
          let angle = deck.live && !reduce ? ctx.date.timeIntervalSince(deck.startTime) * 1.9 : 0.0
          ZStack {
            Rectangle().fill(.black).frame(width: 73, height: 2).offset(y: 29)
            HStack(spacing: 8) {
              Platter(angle: angle)
              Platter(angle: angle + 0.49)
            }
          }
        }.frame(width: 150).accessibilityHidden(true)
        Rectangle().fill(.white.opacity(0.13)).frame(width: 1, height: 57)
        VStack(alignment: .leading, spacing: 5) {
          HStack(spacing: 5) {
            Circle().fill(deck.live ? orange : Color(white: 0.58)).frame(width: 6, height: 6)
              .shadow(color: deck.live ? orange : .clear, radius: 4)
            Text(
              deck.testFolder != nil
                ? "SOUND CHECK" : deck.phase == "Ready" ? "STANDBY" : deck.phase.uppercased()
            ).tracking(1)
          }.font(mono)
          Text(deck.time).font(.system(size: 26, weight: .medium, design: .monospaced)).tracking(
            -1.3
          ).fixedSize()
          HStack(spacing: 3) {
            ForEach(0..<26) { i in
              Rectangle().fill(
                i < 1 + deck.elapsed * 25 / (deck.testFolder == nil ? deck.minutes * 60 : 8)
                  ? orange : cream.opacity(0.36)
              ).frame(width: 2, height: i % 5 == 0 ? 8 : 4)
            }
          }
        }.foregroundStyle(Color(red: 1, green: 0.94, blue: 0.81)).frame(maxWidth: .infinity)
      }.frame(height: 84).background(
        LinearGradient(
          colors: [Color(white: 0.20), Color(white: 0.085)], startPoint: .topLeading,
          endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 12)
      )
      .overlay(RoundedRectangle(cornerRadius: 12).stroke(.black.opacity(0.64), lineWidth: 1.5))
    }.padding(.horizontal, 11).padding(.top, 9).padding(.bottom, 11)
      .background(
        LinearGradient(
          colors: [
            Color(red: 1, green: 0.49, blue: 0.235), orange,
            Color(red: 0.94, green: 0.285, blue: 0.08),
          ], startPoint: .topLeading, endPoint: .bottomTrailing),
        in: RoundedRectangle(cornerRadius: 20)
      )
      .overlay(RoundedRectangle(cornerRadius: 20).stroke(.white.opacity(0.28), lineWidth: 1))
      .compositingGroup()
      .shadow(color: Color(red: 0.65, green: 0.21, blue: 0.055), radius: 0, y: 3)
      .shadow(color: .black.opacity(0.15), radius: 6, y: 6)
  }
}

private struct Meter: View {
  let value: Float
  let enabled: Bool
  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<15, id: \.self) { i in
        Capsule().fill(
          enabled && Float(i) < max(0, 15 + 5 * log10(max(value, 0.00001)))
            ? accent : ink.opacity(enabled ? 0.24 : 0.09)
        ).frame(width: 3, height: i % 4 == 0 ? 13 : 8)
      }
    }.animation(.easeOut(duration: 0.14), value: value).accessibilityHidden(true)
  }
}
private struct Switch: View {
  @Binding var on: Bool
  var name: String
  var body: some View {
    Button {
      on.toggle()
    } label: {
      ZStack {
        Capsule().fill(on ? orange : Color(white: 0.78)).overlay(
          Capsule().stroke(edge, lineWidth: 0.8))
        Circle().fill(.white).shadow(color: .black.opacity(0.27), radius: 1, y: 1).padding(2)
          .offset(x: on ? 8 : -8)
      }.frame(width: 36, height: 20).animation(.easeOut(duration: 0.13), value: on)
    }.buttonStyle(.plain).accessibilityLabel(name).accessibilityValue(on ? "On" : "Off")
  }
}
private struct Row: View {
  let icon: String
  let title: String
  var body: some View {
    HStack(spacing: 9) {
      Image(systemName: icon).font(.system(size: 14, weight: .medium)).frame(width: 18)
      Text(title).font(.system(size: 13, weight: .medium)).fixedSize()
    }
  }
}
private struct Inset: ViewModifier {
  func body(content: Content) -> some View {
    content.padding(.horizontal, 13).background(
      cream.opacity(0.75), in: RoundedRectangle(cornerRadius: 14)
    ).overlay(RoundedRectangle(cornerRadius: 14).stroke(edge, lineWidth: 0.8))
  }
}

struct Panel: View {
  @ObservedObject var deck: Deck
  @State private var stirred = Date.distantPast
  @State private var library = false
  @State private var selection: URL?
  @State private var sessions: [URL] = []
  @State private var showTest = false
  var height: CGFloat
  var bound: Bool { deck.running || deck.pending > 0 }
  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 6) {
        if library {
          Button {
            library = false
            deck.audio?.stop()
            deck.playing = nil
          } label: {
            Image(systemName: "chevron.left").frame(width: 30, height: 30)
          }.buttonStyle(KeyStyle()).accessibilityLabel("Back to recorder")
          Text("Sessions").font(.system(size: 21, weight: .bold)).padding(.leading, 4)
        } else {
          DustMark { stirred = Date() }
          Text("Spool").font(.system(size: 24, weight: .heavy, design: .rounded)).tracking(-1)
        }
        Spacer()
        if library {
          Button {
            try? privateFolder(storage)
            NSWorkspace.shared.open(storage)
          } label: {
            Label("Finder", systemImage: "folder").padding(.horizontal, 10).frame(height: 30)
          }.buttonStyle(KeyStyle())
        } else {
          Button {
            sessions = deck.sessions()
            selection = sessions.first
            if let url = selection { deck.load(url) }
            library = true
          } label: {
            Label("Sessions", systemImage: "tray.full").font(.system(size: 12, weight: .medium))
              .padding(.horizontal, 10).frame(height: 30)
          }.buttonStyle(KeyStyle()).disabled(bound)
        }
        Menu {
          Button("Test both inputs…") { showTest = true }.disabled(bound)
          Button("Microphone access…") { privacy("Microphone") }
          Button("System audio access…") { privacy("ScreenCapture") }
          Divider()
          Button("Quit Spool") { NSApp.terminate(nil) }.keyboardShortcut("q").disabled(bound)
        } label: {
          Image(systemName: "ellipsis").frame(width: 30, height: 30).contentShape(Rectangle())
        }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize().frame(
          width: 32, height: 30
        ).accessibilityLabel("More options")
      }.padding(.horizontal, 18).frame(height: 58)
      if library {
        shelf
      } else {
        ScrollView {
          VStack(spacing: 14) {
            Machine(deck: deck).padding(.bottom, 4)
            inputs
            settings

          }.padding(.horizontal, 18).padding(.top, 2).padding(.bottom, 8)
        }.scrollBounceBehavior(.basedOnSize)
        VStack(spacing: 9) {
          if !deck.message.isEmpty && !deck.running {
            notice
          } else {
            Text(hint).font(.system(size: 12)).foregroundStyle(subtle).multilineTextAlignment(
              .center
            ).fixedSize(horizontal: false, vertical: true)
          }
          Button {
            if deck.live {
              deck.stop()
            } else if deck.route == "astra" {
              deck.confirm = true
            } else {
              deck.begin()
            }
          } label: {
            HStack(spacing: 9) {
              if deck.live {
                RoundedRectangle(cornerRadius: 3).fill(orange).frame(width: 14, height: 14)
              } else {
                Circle().fill(orange).overlay(Circle().stroke(.white.opacity(0.24))).frame(
                  width: 15, height: 15)
              }
              Text(buttonTitle).font(.system(size: 15, weight: .semibold))
            }.frame(maxWidth: .infinity).frame(height: 46).contentShape(Rectangle())
          }.buttonStyle(KeyStyle(dark: true)).disabled(blocked).opacity(blocked ? 0.56 : 1)
        }.padding(.horizontal, 18).padding(.bottom, 17).padding(.top, 5)
      }
    }.frame(width: 374, height: height).foregroundStyle(ink).background { DeskPaper(stir: stirred) }
      .onChange(of: deck.tracks) { stirred = Date() }
      .onChange(of: deck.route) { stirred = Date() }
      .onChange(of: library) { stirred = Date() }
      .clipShape(RoundedRectangle(cornerRadius: 22)).overlay(
        RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.75), lineWidth: 1)
      )
      .environment(\.colorScheme, .light).tint(accent)
      .alert("Send audio to Astra?", isPresented: $deck.confirm) {
        Button("Cancel", role: .cancel) {}
        Button("Record and send") { deck.begin() }
      } message: {
        Text(
          "Selected audio tracks go to OpenAI through Codex every five minutes and on stop. Up to \(deck.cap) requests. Only record with permission."
        )
      }
      .alert("Check both inputs?", isPresented: $showTest) {
        Button("Cancel", role: .cancel) {}
        Button("Test for 8 seconds") {
          library = false
          deck.check()
        }
      } message: {
        Text(
          "Speak and play a sound on this Mac. Spool checks both tracks locally and deletes the test audio."
        )
      }
  }
  var blocked: Bool {
    deck.tracks.isEmpty || (deck.running && !deck.live) || (!deck.running && deck.pending > 0)
  }
  var buttonTitle: String {
    if deck.live { return deck.testFolder == nil ? "Stop recording" : "End sound check" }
    if deck.running { return deck.phase + "…" }
    if deck.pending > 0 { return "Finishing notes…" }
    return "Start office mode"
  }
  var hint: String {
    if deck.testFolder != nil { return "Both inputs · Test audio is deleted automatically" }
    if deck.live {
      return "Recording until "
        + deck.startTime.addingTimeInterval(Double(deck.minutes * 60)).formatted(
          date: .omitted, time: .shortened)
    }
    if deck.tracks.isEmpty { return "Turn on an audio input to record." }
    if deck.route == "astra" { return "Audio goes to Astra · Up to \(deck.cap) Codex requests" }
    return "On this Mac  ·  Audio expires in 12 hours unless kept"
  }
  var inputs: some View {
    VStack(spacing: 0) {
      ForEach(Track.allCases) { track in
        let binding = track == .mic ? $deck.mic : $deck.system
        HStack(spacing: 14) {
          Row(icon: track.icon, title: track == .mic ? "Microphone" : "System audio")
          Spacer(minLength: 2)
          Meter(value: deck.levels[track] ?? 0, enabled: binding.wrappedValue)
          Switch(on: binding, name: track.rawValue)
        }.frame(height: 38)
        Divider()
      }
      HStack {
        Row(icon: "text.viewfinder", title: "Screen text")
        Spacer()
        Text("Main display").font(.system(size: 12)).foregroundStyle(subtle).padding(.trailing, 6)
        Switch(on: $deck.ocr, name: "Read main display")
      }.frame(height: 38).help(
        "Read visible text locally about every 20 seconds. No video is saved.")
    }.modifier(Inset()).disabled(deck.running)
  }
  var settings: some View {
    VStack(spacing: 0) {
      HStack(spacing: 6) {
        Row(icon: "text.alignleft", title: "Notes")
        Spacer(minLength: 0)
        HStack(spacing: 2) {
          ForEach(["local", "astra", "off"], id: \.self) { v in
            Button {
              deck.route = v
            } label: {
              Text(v == "off" ? "Audio only" : v.capitalized).font(
                .system(size: 12, weight: deck.route == v ? .semibold : .regular)
              ).fixedSize().padding(.horizontal, 9).frame(height: 24)
                .background {
                  if deck.route == v {
                    RoundedRectangle(cornerRadius: 7).fill(cream).shadow(
                      color: .black.opacity(0.16), radius: 1, y: 1)
                  }
                }
            }.buttonStyle(.plain).accessibilityAddTraits(deck.route == v ? .isSelected : [])
          }
        }.padding(3).background(ink.opacity(0.08), in: RoundedRectangle(cornerRadius: 9))
      }.frame(height: 44)
      Divider()
      HStack {
        Row(icon: "timer", title: "Stop after")
        Spacer()
        Menu {
          ForEach([5, 30, 60, 120, 240, 480], id: \.self) { n in
            Button {
              deck.minutes = n
            } label: {
              if n == deck.minutes {
                Label(durationLabel(n), systemImage: "checkmark")
              } else {
                Text(durationLabel(n))
              }
            }
          }
        } label: {
          HStack(spacing: 7) {
            Text(durationLabel(deck.minutes))
            Image(systemName: "chevron.up.chevron.down").font(.caption)
          }
        }.menuIndicator(.hidden).menuStyle(.borderlessButton).fixedSize().accessibilityLabel(
          "Stop after " + durationLabel(deck.minutes))
      }.frame(height: 38)
    }.modifier(Inset()).disabled(deck.running)
  }
  func privacy(_ pane: String) {
    if let url = URL(
      string: "x-apple.systempreferences:com.apple.preference.security?Privacy_" + pane)
    {
      NSWorkspace.shared.open(url)
    }
  }
  var notice: some View {
    HStack(spacing: 8) {
      let permission = deck.message.contains("access")
      Image(systemName: permission ? "lock.fill" : "info.circle").foregroundStyle(accent)
      Text(deck.message).font(.system(size: 12)).lineLimit(2).help(deck.message)
      Spacer(minLength: 0)
      if permission {
        Button("Settings") {
          privacy(deck.message.contains("mic") ? "Microphone" : "ScreenCapture")
        }.buttonStyle(.plain).fontWeight(.semibold)
      }
      Button {
        deck.message = ""
      } label: {
        Image(systemName: "xmark").frame(width: 18, height: 20)
      }.buttonStyle(.plain).accessibilityLabel("Dismiss")
    }.padding(.horizontal, 9).padding(.vertical, 5).background(
      orange.opacity(0.10), in: RoundedRectangle(cornerRadius: 10))
  }
  var shelf: some View {
    VStack(spacing: 10) {
      if sessions.isEmpty {
        Spacer()
        HStack(spacing: 6) {
          Platter(angle: 0)
          Platter(angle: 0.49)
        }.padding(8).background(ink, in: RoundedRectangle(cornerRadius: 16)).padding(5).background(
          orange, in: RoundedRectangle(cornerRadius: 19)
        ).scaleEffect(0.84).shadow(color: .black.opacity(0.16), radius: 5, y: 4)
        Text("No sessions yet").font(.headline)
        Text("Your first recording and journal will appear here.").multilineTextAlignment(.center)
          .foregroundStyle(subtle)
        Spacer()
      } else {
        Menu {
          ForEach(sessions, id: \.self) { url in
            Button(sessionTitle(url)) {
              deck.audio?.stop()
              deck.playing = nil
              selection = url
              deck.load(url)
            }
          }
        } label: {
          HStack {
            Text(selection.map(sessionTitle) ?? "Choose session").font(.headline)
            Spacer()
            Image(systemName: "chevron.up.chevron.down")
          }
        }.menuStyle(.borderlessButton).menuIndicator(.hidden).padding(12).background(
          cream, in: RoundedRectangle(cornerRadius: 10))
        HStack {
          Button {
            if let url = deck.journal { NSWorkspace.shared.open(url) }
          } label: {
            Label("Open journal", systemImage: "book").padding(9)
          }.buttonStyle(KeyStyle())
          Spacer()
          Button {
            deck.keep()
          } label: {
            Label(
              deck.saved ? "Audio kept" : "Keep audio",
              systemImage: deck.saved ? "bookmark.fill" : "bookmark"
            ).padding(9)
          }.buttonStyle(KeyStyle()).disabled(deck.clips.isEmpty)
        }
        Text(
          deck.saved
            ? "Audio is kept until you release it."
            : "Unkept audio expires after 12 hours. The journal stays."
        ).font(.caption).foregroundStyle(subtle)
        ScrollView {
          if deck.clips.isEmpty {
            Text("No audio left for this session.").foregroundStyle(subtle).padding(.top, 40)
          }
          ForEach(deck.clips, id: \.self) { url in
            let mic = url.lastPathComponent.contains("Microphone")
            let playing = deck.playing == url
            VStack(spacing: 8) {
              Button {
                deck.play(url)
              } label: {
                HStack {
                  Image(systemName: playing ? "stop.circle.fill" : "play.circle.fill").font(.title2)
                    .foregroundStyle(accent)
                  Row(
                    icon: mic ? "mic" : "speaker.wave.2", title: mic ? "Microphone" : "System audio"
                  )
                  Spacer()
                  Text("PART " + String((Int(url.lastPathComponent.prefix(4)) ?? 0) + 1)).font(mono)
                    .foregroundStyle(subtle)
                }.contentShape(Rectangle())
              }.buttonStyle(.plain)
              if playing, let a = deck.audio {
                TimelineView(.periodic(from: .now, by: 0.25)) { _ in
                  HStack {
                    Button {
                      a.currentTime = max(0, a.currentTime - 10)
                    } label: {
                      Image(systemName: "gobackward.10")
                    }
                    Slider(
                      value: Binding(get: { a.currentTime }, set: { a.currentTime = $0 }),
                      in: 0...max(0.1, a.duration))
                    Text(
                      String(format: "%d:%02d", Int(a.currentTime) / 60, Int(a.currentTime) % 60)
                    ).font(mono)
                  }.buttonStyle(.plain)
                }
              }
            }.padding(12).background(cream, in: RoundedRectangle(cornerRadius: 12))
          }
        }
      }
    }.padding(.horizontal, 18).padding(.bottom, 16).frame(maxWidth: .infinity)
  }
  func sessionTitle(_ url: URL) -> String {
    guard let seconds = Double(url.lastPathComponent.split(separator: "-").dropFirst().first ?? "")
    else { return "Office session" }
    return Date(timeIntervalSince1970: seconds).formatted(date: .abbreviated, time: .standard)
  }
}

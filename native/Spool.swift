import AVFoundation
import AppKit
import Combine
import SwiftUI

let storage = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
  .appendingPathComponent("Spool/Office")
let orange = Color(red: 1, green: 0.34, blue: 0.1)
let paper = Color(red: 0.967, green: 0.955, blue: 0.92)
let testRun = CommandLine.arguments.contains("--check-devices")

func appendLine(_ value: String, _ url: URL) throws {
  if !FileManager.default.fileExists(atPath: url.path) {
    try Data().write(to: url, options: .withoutOverwriting)
  }
  let f = try FileHandle(forWritingTo: url)
  defer { try? f.close() }
  try f.seekToEnd()
  try f.write(contentsOf: Data((value + "\n").utf8))
}

func analyzeTrack(_ item: Segment, _ route: String) -> String {
  let p = Process()
  let out = Pipe()
  p.executableURL = URL(fileURLWithPath: "/usr/bin/env")
  var env = ProcessInfo.processInfo.environment
  env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:" + (env["PATH"] ?? "")
  p.environment = env
  p.arguments = [
    "node", Bundle.main.url(forResource: "notes", withExtension: "mjs")!.path, route, item.url.path,
  ]
  p.standardOutput = out
  p.standardError = FileHandle.nullDevice
  do {
    try p.run()
    let bytes = out.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    if p.terminationStatus == 0, let note = String(data: bytes, encoding: .utf8) { return note }
  } catch {}
  return "Analysis unavailable. Check tools and sign-in. Recording kept locally."
}

@MainActor final class Deck: ObservableObject {
  @Published var mic = true
  @Published var system = true
  @Published var ocr = false
  @Published var route = "local"
  @Published var minutes = 60
  @Published var phase = "Ready"
  @Published var message = ""
  @Published var elapsed = 0
  @Published var levels: [Track: Float] = [:]
  @Published var pending = 0
  @Published var clips: [URL] = []
  @Published var playing: URL?
  @Published var saved = false
  @Published var folder: URL?
  @Published var confirm = false
  var recorder: Recorder?
  var audio: AVAudioPlayer?
  var startTime = Date()
  var clock: Timer?
  var expiry: Timer?
  var activity: NSObjectProtocol?
  var token: UUID?
  var requestsRemaining = 0
  var testFolder: URL?
  var previousInputs = (true, true, false)
  let analysis = DispatchQueue(label: "Spool.analysis", qos: .utility)
  var live: Bool { phase == "Recording" }
  var running: Bool { phase != "Ready" }
  var time: String {
    String(format: "%02d:%02d:%02d", elapsed / 3600, elapsed / 60 % 60, elapsed % 60)
  }
  var tracks: Set<Track> { Set(Track.allCases.filter { $0 == .mic ? mic : system }) }
  var journal: URL? { folder?.appendingPathComponent("Journal.md") }
  var cap: Int { Int(ceil(Double(minutes) / 5)) * tracks.count }
  init() {
    sweep()
    if let recent = sessions().first { load(recent) }
    expiry = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.sweep() }
    }
    NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.willSleepNotification, object: nil, queue: .main
    ) { [weak self] _ in Task { @MainActor in self?.stop("Stopped for sleep.") } }
    if testRun {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.check() }
    }
  }
  func sessions() -> [URL] {
    ((try? FileManager.default.contentsOfDirectory(at: storage, includingPropertiesForKeys: nil))
      ?? []).filter { $0.lastPathComponent.hasPrefix("Session-") }.sorted {
        $0.lastPathComponent > $1.lastPathComponent
      }
  }
  func load(_ url: URL) {
    folder = url
    saved = FileManager.default.fileExists(atPath: url.appendingPathComponent("Keep").path)
    refresh()
  }
  func refresh() {
    guard let folder else { return }
    clips =
      ((try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil))
      ?? []).filter { $0.pathExtension == "m4a" }.sorted {
        $0.lastPathComponent > $1.lastPathComponent
      }
  }
  func sweep() {
    for dir in sessions() {
      if FileManager.default.fileExists(atPath: dir.appendingPathComponent("Keep").path) {
        continue
      }
      for url
        in (try? FileManager.default.contentsOfDirectory(
          at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
      where url.pathExtension == "m4a" {
        if let when = try? url.resourceValues(forKeys: [.contentModificationDateKey])
          .contentModificationDate, when.timeIntervalSinceNow < -43200
        {
          try? FileManager.default.removeItem(at: url)
        }
      }
    }
    if !running { refresh() }
  }
  func keep() {
    guard let url = folder?.appendingPathComponent("Keep") else { return }
    do {
      if saved { try FileManager.default.removeItem(at: url) } else { try Data().write(to: url) }
      saved.toggle()
      sweep()
    } catch { message = error.localizedDescription }
  }
  func play(_ url: URL) {
    audio?.stop()
    if playing == url {
      playing = nil
      return
    }
    do {
      let a = try AVAudioPlayer(contentsOf: url)
      guard a.play() else { throw Failure("Could not play track.") }
      audio = a
      playing = url
      DispatchQueue.main.asyncAfter(deadline: .now() + a.duration + 0.1) {
        if self.audio === a { self.playing = nil }
      }
    } catch { message = error.localizedDescription }
  }
  func log(_ text: String, at date: Date = Date(), to path: URL? = nil) {
    guard let url = path ?? journal else { return }
    let safe = text.split(separator: "\n").map { "    " + $0 }.joined(separator: "\n")
    do {
      try appendLine("\n## " + ISO8601DateFormatter().string(from: date) + "\n\n" + safe, url)
    } catch { message = "Journal write failed. Check disk space." }
  }
  func complete(_ item: Segment, route: String) {
    guard let dir = folder, dir.path == item.url.deletingLastPathComponent().path,
      let path = journal
    else { return }
    let title =
      item.track.rawValue + " · " + String(format: "%.1f s", item.seconds) + " · "
      + item.url.lastPathComponent
    log(title, at: item.start)
    if !clips.contains(item.url) { clips.insert(item.url, at: 0) }
    guard route != "off" else { return }
    if route == "astra" {
      guard requestsRemaining > 0 else {
        log("Astra request limit reached. Extra fragment kept locally.")
        return
      }
      requestsRemaining -= 1
    }
    pending += 1
    analysis.async {
      let note = analyzeTrack(item, route)
      DispatchQueue.main.async {
        self.log(title + " · " + route + "\n" + note, at: item.start, to: path)
        self.pending -= 1
        if note.hasPrefix("Analysis unavailable") {
          self.message = note
          if route == "astra" && self.folder?.path == dir.path { self.stop(note) }
        }
      }
    }
  }
  func begin(test: Bool = false) {
    guard !running, !tracks.isEmpty else { return }
    audio?.stop()
    playing = nil
    let id = UUID()
    token = id
    let processing = test ? "off" : route
    requestsRemaining = cap
    phase = "Connecting"
    elapsed = 0
    message = ""
    let now = Date()
    let dir =
      test
      ? FileManager.default.temporaryDirectory.appendingPathComponent("SpoolCheck-" + id.uuidString)
      : storage.appendingPathComponent(
        "Session-" + String(Int(now.timeIntervalSince1970)) + "-" + id.uuidString.prefix(6))
    do {
      try privateFolder(dir)
      if test { testFolder = dir }
      load(dir)
      try appendLine(
        "# Spool Office · " + ISO8601DateFormatter().string(from: now) + "\n\n"
          + tracks.map { $0.rawValue }.sorted().joined(separator: " / ") + " · " + processing
          + (ocr ? " · local display text" : ""), journal!)
    } catch {
      phase = "Ready"
      message = error.localizedDescription
      return
    }
    let r = Recorder(
      dir, now, tracks, ocr,
      close: { [weak self] item in
        DispatchQueue.main.async { self?.complete(item, route: processing) }
      },
      text: { [weak self] body, date in
        DispatchQueue.main.async {
          if self?.token == id { self?.log("Display · OCR\n" + body, at: date) }
        }
      },
      problem: { [weak self] err in
        DispatchQueue.main.async { if self?.token == id { self?.stop(err) } }
      })
    recorder = r
    Task { [self] in
      do {
        try await r.start()
        guard token == id else {
          await r.stop()
          return
        }
        phase = "Recording"
        startTime = Date()
        activity = ProcessInfo.processInfo.beginActivity(
          options: [.userInitiatedAllowingIdleSystemSleep], reason: "Recording Spool Office tracks")
        clock = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in
          Task { @MainActor in self?.tick() }
        }
      } catch {
        let why: String
        if AVCaptureDevice.authorizationStatus(for: .audio) == .denied && mic {
          why = "Allow microphone access in Settings."
        } else if error.localizedDescription.contains("TCC") || (error as NSError).code == -3801 {
          why = "Allow screen and system audio access for Spool."
        } else {
          why = error.localizedDescription
        }
        await r.stop()
        phase = "Ready"
        recorder = nil
        token = nil
        message = why
        if test { finishTest(why) }
      }
    }
  }
  func tick() {
    guard live, let r = recorder else { return }
    levels = r.levels()
    elapsed = Int(-startTime.timeIntervalSinceNow)
    if elapsed >= (testFolder == nil ? minutes * 60 : 8) { stop("Session finished.") }
  }
  func stop(_ reason: String = "") {
    guard let r = recorder, phase != "Stopping" else { return }
    phase = "Stopping"
    token = nil
    clock?.invalidate()
    clock = nil
    Task { [self] in
      await r.stop()
      if let a = activity {
        ProcessInfo.processInfo.endActivity(a)
        activity = nil
      }
      recorder = nil
      levels = [:]
      phase = "Ready"
      message = reason
      log("Stopped · " + reason)
      refresh()
      if testFolder != nil { finishTest(reason) }
    }
  }
  func check() {
    guard !running && pending == 0 else { return }
    previousInputs = (mic, system, ocr)
    mic = true
    system = true
    ocr = false
    begin(test: true)
  }
  func finishTest(_ reason: String) {
    guard let dir = testFolder else { return }
    var report = [reason]
    for track in Track.allCases {
      guard let url = clips.first(where: { $0.lastPathComponent.contains(track.rawValue) }),
        let f = try? AVAudioFile(forReading: url),
        let b = AVAudioPCMBuffer(
          pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)),
        (try? f.read(into: b)) != nil, let samples = b.floatChannelData
      else {
        report.append(track.rawValue + " · no decodable file")
        continue
      }
      var peak: Float = 0
      for i in 0..<Int(b.frameLength) { peak = max(peak, abs(samples[0][i])) }
      report.append(
        track.rawValue
          + String(
            format: " · %.2f s · %d ch · peak %.5f",
            Double(b.frameLength) / f.processingFormat.sampleRate, f.processingFormat.channelCount,
            peak))
    }
    message = report.joined(separator: "\n")
    try? privateFolder(storage)
    try? message.write(
      to: storage.appendingPathComponent("Last check.txt"), atomically: true, encoding: .utf8)
    do { try FileManager.default.removeItem(at: dir) } catch {
      message += "\nCould not delete test files at " + dir.path
    }
    (mic, system, ocr) = previousInputs
    message =
      reason.contains("access")
      ? reason
      : clips.count == 2 && !report.joined().contains("no decodable")
        ? "Both tracks recorded. Test audio removed."
        : "Check your inputs and run the sound check again."
    testFolder = nil
    folder = nil
    clips = []
    if let last = sessions().first { load(last) }
  }
}

@main @MainActor final class Spool: NSObject, NSApplicationDelegate {
  static func main() {
    let app = NSApplication.shared
    let delegate = Spool()
    app.delegate = delegate
    app.setActivationPolicy(.accessory)
    withExtendedLifetime(delegate) { app.run() }
  }
  var deck: Deck!
  var status: NSStatusItem!
  let popup = Floater(
    contentRect: .zero, styleMask: [.borderless], backing: .buffered, defer: false)
  var blur: NSObjectProtocol?
  func statusLogo() -> NSImage {
    let img = NSImage(size: NSSize(width: 21, height: 20), flipped: false) { rect in
      let t = NSAffineTransform()
      t.translateX(by: 10.5, yBy: 10)
      t.rotate(byDegrees: 32)
      t.concat()
      NSColor.black.setStroke()
      for i in -1...1 {
        let line = NSBezierPath(
          ovalIn: NSRect(x: CGFloat(i) * 3.7 - 3.65, y: -7.7, width: 7.3, height: 15.4))
        line.lineWidth = 1.65
        line.stroke()
      }
      return true
    }
    img.isTemplate = true
    return img
  }
  var hosted: NSHostingView<Panel>!
  var observation: AnyCancellable?
  func applicationDidFinishLaunching(_ notification: Notification) {
    deck = Deck()
    status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    guard let button = status.button else { return }
    button.target = self
    button.action = #selector(toggle)
    button.imagePosition = .imageLeading
    button.toolTip = "Spool · Office recorder"
    popup.isOpaque = false
    popup.backgroundColor = .clear
    popup.hasShadow = true
    popup.level = .statusBar
    popup.hidesOnDeactivate = true
    popup.isReleasedWhenClosed = false
    popup.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    popup.title = "Spool"
    hosted = NSHostingView(rootView: Panel(deck: deck, height: 554))
    hosted.sizingOptions = []
    popup.contentView = hosted
    blur = NotificationCenter.default.addObserver(
      forName: NSWindow.didResignKeyNotification, object: popup, queue: .main
    ) { [weak self] _ in
      DispatchQueue.main.async {
        guard let self, !self.popup.isKeyWindow, self.popup.attachedSheet == nil else { return }
        self.popup.orderOut(nil)
      }
    }
    let logo = statusLogo()
    observation = deck.$phase.combineLatest(deck.$elapsed).sink { phase, seconds in
      let live = phase == "Recording"
      let symbol = live ? "record.circle.fill" : "recordingtape"
      button.image =
        live ? NSImage(systemSymbolName: symbol, accessibilityDescription: "Spool") : logo
      button.title = live ? String(format: " REC %02d:%02d", seconds / 60, seconds % 60) : ""
    }
    if !testRun { DispatchQueue.main.async { self.show() } }
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    show()
    return true
  }
  @objc func toggle() {
    if popup.isVisible { popup.orderOut(nil) } else { show() }
  }
  func show() {
    guard let button = status?.button else { return }
    NSApp.activate(ignoringOtherApps: true)
    guard let screen = button.window?.screen ?? NSScreen.main else { return }
    let bounds = screen.visibleFrame
    let height = min(554, bounds.height - 20)
    let center = button.window?.frame.midX ?? bounds.maxX
    let x = max(bounds.minX + 8, min(bounds.maxX - 382, center - 187))
    hosted.rootView = Panel(deck: deck, height: height)
    popup.setFrame(
      NSRect(x: x, y: bounds.maxY - height - 6, width: 374, height: height), display: true)
    popup.makeKeyAndOrderFront(nil)
  }
}
final class Floater: NSPanel {
  override var canBecomeKey: Bool { true }
  override func cancelOperation(_ sender: Any?) { orderOut(nil) }
}

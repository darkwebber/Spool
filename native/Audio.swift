import AVFoundation
import ScreenCaptureKit
import Vision

enum Track: String, CaseIterable, Identifiable {
  case mic = "Microphone"
  case system = "System"
  var id: String { rawValue }
  var icon: String { self == .mic ? "mic.fill" : "speaker.wave.2.fill" }
}

struct Failure: LocalizedError {
  var errorDescription: String?
  init(_ text: String) { errorDescription = text }
}

func privateFolder(_ url: URL) throws {
  try FileManager.default.createDirectory(
    at: url, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
}

struct Segment {
  let url: URL
  let track: Track
  let start: Date
  let seconds: Double
}

// All writer state lives on one serial queue. The two inputs can have
// different sample rates, timestamps, channels and buffer lengths.
final class Writer {
  let track: Track
  let folder: URL
  let epoch: Date
  var segment = -1
  var file: AVAudioFile?
  var opened = Date()
  var count: Int64 = 0
  var peak: Float = 0
  var frames: Int64 = 0
  var onClose: (Segment) -> Void
  init(_ track: Track, _ folder: URL, _ epoch: Date, _ onClose: @escaping (Segment) -> Void) {
    self.track = track
    self.folder = folder
    self.epoch = epoch
    self.onClose = onClose
  }
  func finish() {
    guard let f = file else { return }
    let item = Segment(
      url: f.url, track: track, start: opened,
      seconds: Double(frames) / f.processingFormat.sampleRate)
    f.close()
    file = nil
    if frames > 0 { onClose(item) }
    frames = 0
  }
  func write(_ pcm: AVAudioPCMBuffer, at: Date) throws {
    guard pcm.frameLength > 0, let data = pcm.floatChannelData else { return }
    let slice = Int(max(0, at.timeIntervalSince(epoch)) / 300)
    if slice != segment || file?.processingFormat != pcm.format {
      finish()
      segment = slice
      opened = at
      let name = String(format: "%04d-", slice) + track.rawValue + "-" + String(count) + ".m4a"
      let settings: [String: Any] = [
        AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: pcm.format.sampleRate,
        AVNumberOfChannelsKey: Int(pcm.format.channelCount), AVEncoderBitRateKey: 96000,
      ]
      file = try AVAudioFile(
        forWriting: folder.appendingPathComponent(name), settings: settings,
        commonFormat: .pcmFormatFloat32, interleaved: pcm.format.isInterleaved)
    }
    try file!.write(from: pcm)
    var level: Float = 0
    for ch in 0..<Int(pcm.format.channelCount) {
      for i in stride(from: 0, to: Int(pcm.frameLength), by: 4) {
        level = max(level, abs(data[ch][i * pcm.stride]))
      }
    }
    peak = max(peak, level)
    frames += Int64(pcm.frameLength)
    count += Int64(pcm.frameLength)
  }
}

final class Recorder: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
  let queue = DispatchQueue(label: "Spool.tracks")
  let vision = DispatchQueue(label: "Spool.vision", qos: .utility)
  var writers: [Track: Writer] = [:]
  var display: SCStream?
  var engine: AVAudioEngine?
  var ended = false, reading = false
  var prior = ""
  var lastImage = Date.distantPast
  let ocr: Bool
  let problem: (String) -> Void
  let text: (String, Date) -> Void
  init(
    _ folder: URL, _ epoch: Date, _ tracks: Set<Track>, _ ocr: Bool,
    close: @escaping (Segment) -> Void, text: @escaping (String, Date) -> Void,
    problem: @escaping (String) -> Void
  ) {
    self.ocr = ocr
    self.problem = problem
    self.text = text
    super.init()
    for t in tracks { writers[t] = Writer(t, folder, epoch, close) }
  }
  func start() async throws {
    if writers[.mic] != nil {
      guard await AVCaptureDevice.requestAccess(for: .audio) else {
        throw Failure("Allow Spool in Privacy & Security → Microphone, then retry.")
      }
    }
    if writers[.system] != nil || ocr {
      let content = try await SCShareableContent.excludingDesktopWindows(
        true, onScreenWindowsOnly: true)
      guard
        let main = content.displays.first(where: { $0.displayID == CGMainDisplayID() })
          ?? content.displays.first
      else { throw Failure("No active display.") }
      let filter = SCContentFilter(
        display: main,
        excludingApplications: content.applications.filter { $0.processID == getpid() },
        exceptingWindows: [])
      let cfg = SCStreamConfiguration()
      cfg.width = ocr ? min(1800, main.width * 2) : 4
      cfg.height = ocr ? max(2, cfg.width * main.height / main.width) : 4
      cfg.minimumFrameInterval = CMTime(value: 1, timescale: 1)
      cfg.showsCursor = false
      cfg.queueDepth = 3
      cfg.capturesAudio = writers[.system] != nil
      cfg.excludesCurrentProcessAudio = true
      cfg.sampleRate = 48000
      cfg.channelCount = 2
      let s = SCStream(filter: filter, configuration: cfg, delegate: self)
      if cfg.capturesAudio { try s.addStreamOutput(self, type: .audio, sampleHandlerQueue: queue) }
      if ocr { try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: queue) }
      try await s.startCapture()
      display = s
    }
    if writers[.mic] != nil {
      let e = AVAudioEngine()
      let node = e.inputNode
      let format = node.outputFormat(forBus: 0)
      guard format.channelCount > 0, format.sampleRate > 0 else {
        throw Failure("Connect a microphone and try again.")
      }
      node.installTap(onBus: 0, bufferSize: 2048, format: format) { [weak self] buffer, _ in
        let now = Date()
        self?.queue.async { [weak self] in self?.accept(buffer, .mic, now) }
      }
      engine = e
      try e.start()
    }
  }
  func accept(_ buffer: AVAudioPCMBuffer, _ track: Track, _ now: Date) {
    guard !ended else { return }
    do { try writers[track]?.write(buffer, at: now) } catch {
      ended = true
      problem("Could not write " + track.rawValue + ": " + error.localizedDescription)
    }
  }
  func stream(_ stream: SCStream, didStopWithError error: Error) {
    queue.async { if !self.ended { self.problem(error.localizedDescription) } }
  }
  func stream(
    _ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer, of type: SCStreamOutputType
  ) {
    guard !ended, sample.isValid, sample.dataReadiness == .ready else { return }
    let now = Date()
    if type == .screen {
      guard ocr, !reading, now.timeIntervalSince(lastImage) >= 20, let pixels = sample.imageBuffer
      else { return }
      lastImage = now
      reading = true
      vision.async {
        let req = VNRecognizeTextRequest()
        req.automaticallyDetectsLanguage = true
        try? VNImageRequestHandler(cvPixelBuffer: pixels).perform([req])
        let body = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }.filter {
          $0.range(
            of: #"(?i)password|token|secret|api.?key|verification code|[a-z0-9_-]{36,}"#,
            options: .regularExpression) == nil
        }.prefix(50).joined(separator: "\n")
        self.queue.async {
          self.reading = false
          if !self.ended && !body.isEmpty && body != self.prior {
            self.text(String(body.prefix(1800)), now)
            self.prior = body
          }
        }
      }
      return
    }
    guard type == .audio, let desc = sample.formatDescription else { return }
    let format = AVAudioFormat(cmAudioFormatDescription: desc)
    guard
      let pcm = AVAudioPCMBuffer(
        pcmFormat: format, frameCapacity: AVAudioFrameCount(sample.numSamples))
    else { return }
    pcm.frameLength = pcm.frameCapacity
    let status = CMSampleBufferCopyPCMDataIntoAudioBufferList(
      sample, at: 0, frameCount: Int32(sample.numSamples), into: pcm.mutableAudioBufferList)
    if status == noErr {
      accept(pcm, .system, now)
    } else {
      problem("System audio format changed. Restart the session.")
    }
  }
  func levels() -> [Track: Float] {
    queue.sync {
      writers.mapValues { w in
        defer { w.peak = 0 }
        return w.peak
      }
    }
  }
  func stop() async {
    queue.sync { ended = true }
    engine?.inputNode.removeTap(onBus: 0)
    engine?.stop()
    engine = nil
    try? await display?.stopCapture()
    display = nil
    queue.sync { for w in writers.values { w.finish() } }
  }
}

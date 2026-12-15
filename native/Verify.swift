import AVFoundation
import Foundation

@main struct Verify {
  static func main() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try privateFolder(dir)
    defer { try? FileManager.default.removeItem(at: dir) }
    let start = Date()
    var files = [Segment]()
    let r = Recorder(
      dir, start, Set(Track.allCases), false, close: { files.append($0) },
      text: { _, _ in fatalError() }, problem: { fatalError($0) })
    for pass in 0..<2 {
      for index in 0..<100 {
        for track in Track.allCases {
          let hz: Double = track == .mic ? 440 : 880
          let channels: AVAudioChannelCount = track == .mic ? 1 : 2
          let format = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: channels)!
          let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 480)!
          pcm.frameLength = 480
          for ch in 0..<Int(channels) {
            for i in 0..<480 {
              pcm.floatChannelData![ch][i] = Float(
                0.3 * sin(Double(index * 480 + i) * 2 * Double.pi * hz / 48000))
            }
          }
          r.accept(pcm, track, start.addingTimeInterval(Double(300 * pass) + Double(index) / 100))
        }
      }
    }
    for w in r.writers.values { w.finish() }
    precondition(files.count == 4)
    for file in files {
      let a = try AVAudioFile(forReading: file.url)
      let b = AVAudioPCMBuffer(
        pcmFormat: a.processingFormat, frameCapacity: AVAudioFrameCount(a.length))!
      try a.read(into: b)
      precondition(abs(file.seconds - 1) < 0.001)
      precondition(a.processingFormat.channelCount == (file.track == .mic ? 1 : 2))
      let player = try AVAudioPlayer(contentsOf: file.url)
      precondition(abs(player.duration - 1) < 0.15)
      for ch in 0..<Int(a.processingFormat.channelCount) {
        func strength(_ freq: Double) -> Double {
          var s = 0.0
          var c = 0.0
          for i in 0..<Int(b.frameLength) {
            let phase = Double(i) * freq * 2 * Double.pi / 48000
            let x = Double(b.floatChannelData![ch][i])
            s += x * sin(phase)
            c += x * cos(phase)
          }
          return hypot(s, c) / Double(b.frameLength)
        }
        let wanted = strength(file.track == .mic ? 440 : 880)
        let other = strength(file.track == .mic ? 880 : 440)
        precondition(wanted > 0.1 && other < wanted / 100)
        print(
          file.url.lastPathComponent, "channel", ch + 1, "other tone",
          Int(20 * log10(max(1e-9, other / wanted))), "dB")
      }
    }
    print("Dual-track isolation, playback decoding and five-minute rollover passed")
  }
}

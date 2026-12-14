import Foundation
import Vision
import ImageIO
let input = FileHandle.standardInput.readDataToEndOfFile()
guard let src = CGImageSourceCreateWithData(input as CFData,nil),
 let img = CGImageSourceCreateImageAtIndex(src,0,nil) else {exit(2)}
if CommandLine.arguments.contains("--test-image") {exit(0)}
let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = false
req.automaticallyDetectsLanguage = true
try VNImageRequestHandler(cgImage:img).perform([req])
let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first }.filter { $0.confidence > 0.45 }.map { $0.string }
print(lines.joined(separator:"\n"))

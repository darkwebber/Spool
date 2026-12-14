import Foundation
import SoundAnalysis
class Observer: NSObject, SNResultsObserving {
 var spans = [[String:Any]]()
 var error: Error?
 func request(_ request: SNRequest, didFailWithError e: Error) { error = e }
 func request(_ request: SNRequest, didProduce result: SNResult) {
  guard let r = result as? SNClassificationResult else {return}
  for c in r.classifications.prefix(4) where c.confidence >= 0.22 {
   spans.append(["label":c.identifier, "score":Int(c.confidence*100), "start":r.timeRange.start.seconds, "duration":r.timeRange.duration.seconds])
  }
 }
}
let req = try SNClassifySoundRequest(classifierIdentifier: .version1)
if CommandLine.arguments.count == 1 {print(req.knownClassifications.joined(separator:" "));exit(0)}
let observer = Observer()
let file = try SNAudioFileAnalyzer(url: URL(fileURLWithPath:CommandLine.arguments[1]))
req.overlapFactor = 0.5
try file.add(req,withObserver:observer)
file.analyze()
if let error = observer.error {throw error}
print(String(data:try JSONSerialization.data(withJSONObject:observer.spans),encoding:.utf8)!)

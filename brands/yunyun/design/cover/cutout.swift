import Foundation
import Vision
import CoreImage
import AppKit
let args = CommandLine.arguments
let input = CIImage(contentsOf: URL(fileURLWithPath: args[1]))!
let req = VNGeneratePersonSegmentationRequest()
req.qualityLevel = .accurate
req.outputPixelFormat = kCVPixelFormatType_OneComponent8
let handler = VNImageRequestHandler(ciImage: input, options: [:])
try handler.perform([req])
let maskBuf = req.results!.first!.pixelBuffer
var mask = CIImage(cvPixelBuffer: maskBuf)
mask = mask.transformed(by: CGAffineTransform(scaleX: input.extent.width / mask.extent.width, y: input.extent.height / mask.extent.height))
let blend = CIFilter(name: "CIBlendWithMask")!
blend.setValue(input, forKey: kCIInputImageKey)
blend.setValue(CIImage.empty(), forKey: kCIInputBackgroundImageKey)
blend.setValue(mask, forKey: kCIInputMaskImageKey)
let ctx = CIContext()
let out = blend.outputImage!.cropped(to: input.extent)
try ctx.writePNGRepresentation(of: out, to: URL(fileURLWithPath: args[2]), format: .RGBA8, colorSpace: CGColorSpaceCreateDeviceRGB())
print("ok")

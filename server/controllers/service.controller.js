import { ServiceProvider, User } from "../models/user-model.js";
import cloudinary from "../utils/cloudinary.js";

// Helper to upload to Cloudinary
const uploadToCloudinary = (fileBuffer, folder) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ resource_type: "auto", folder }, (err, result) => {
        if (err) reject(err);
        else resolve(result.secure_url);
      })
      .end(fileBuffer);
  });

export const getServiceProviders = async (req, res) => {
  const { keyword, verified } = req.query;
  try {
    let query = {};
    if (keyword) {
      query.$or = [
        { name: { $regex: keyword, $options: "i" } },
        { skills: { $regex: keyword, $options: "i" } },
      ];
    }
    if (verified === "true") {
      query.verified = true;
    }
    const providers = await ServiceProvider.find(query);
    res.status(200).json(providers);
  } catch (error) {
    res
      .status(500)
      .json({ message: "Internal Server Error", error: error.message });
  }
};

export const queryServiceProviders = async (req, res) => {
  try {
    const { search, lat, lon, isVerified } = req.query;
    const filters = {};

    if (search) {
      filters.$or = [{ professionName: new RegExp(search, "i") }];
    }

    if (isVerified !== "" && isVerified !== undefined) {
      filters.isVerified = isVerified === "true";
    }

    if (lat && lon) {
      filters.locationCovered = {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: [parseFloat(lon), parseFloat(lat)],
          },
          $maxDistance: 10000, // 10 km radius
        },
      };
    }

    const serviceProviders = await ServiceProvider.find(filters);
    res.json(serviceProviders);
  } catch (error) {
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const postService = async (req, res) => {
  try {
    const {
      userId,
      firstName,
      lastName,
      professionName,
      company,
      experience,
      jobDescription,
      locationCovered,
      mobileNumbers,
      whatsappNumbers,
      sameWhatsApp,
      email,
      services,
      availableWeekends,
    } = req.body;

    // Parse location
    let parsedLocation = [];
    try {
      parsedLocation = JSON.parse(locationCovered);
    } catch (e) {
      parsedLocation = [];
    }
    if (!Array.isArray(parsedLocation)) parsedLocation = [parsedLocation];

    const geoLocation = {
      type: "Point",
      coordinates: parsedLocation[0]?.coordinates || [],
      name: parsedLocation[0]?.name || "Unknown location",
    };

    if (
      !Array.isArray(geoLocation.coordinates) ||
      geoLocation.coordinates.length !== 2
    ) {
      return res.status(400).json({ error: "Invalid coordinates format" });
    }

    // Upload files
    const [image, aadhaar, quotationFile, termsFile, logoImg] =
      await Promise.all([
        req.files?.image?.[0]
          ? uploadToCloudinary(req.files.image[0].buffer, "profile_pictures")
          : null,
        req.files?.aadhaar?.[0]
          ? uploadToCloudinary(req.files.aadhaar[0].buffer, "aadhaar_cards")
          : null,
        req.files?.quotationFile?.[0]
          ? uploadToCloudinary(req.files.quotationFile[0].buffer, "quotations")
          : null,
        req.files?.termsFile?.[0]
          ? uploadToCloudinary(req.files.termsFile[0].buffer, "terms")
          : null,
        req.files?.logoImg?.[0]
          ? uploadToCloudinary(req.files.logoImg[0].buffer, "logos")
          : null,
      ]);

    const workImageUrls = await Promise.all(
      (req.files?.workImages || []).map((file) =>
        uploadToCloudinary(file.buffer, "work_images")
      )
    );

    const certificationUrls = await Promise.all(
      (req.files?.certifications || []).map((file) =>
        uploadToCloudinary(file.buffer, "certifications")
      )
    );

    const newServiceProvider = new ServiceProvider({
      userId,
      firstName,
      lastName,
      professionName,
      email,
      jobDescription,
      company,
      experience,
      locationCovered: geoLocation,
      mobileNumbers:
        typeof mobileNumbers === "string" ? mobileNumbers.split(",") : [],
      whatsappNumbers:
        typeof whatsappNumbers === "string" ? whatsappNumbers.split(",") : [],
      sameWhatsApp: sameWhatsApp === "true",
      availableWeekends: availableWeekends === "true",
      aadhaar,
      quotationFile,
      termsFile,
      certifications: certificationUrls,
      logoImg,
      services,
      image,
      workImages: workImageUrls,
    });

    await newServiceProvider.save();

    await User.findByIdAndUpdate(userId, {
      serviceProviderId: newServiceProvider._id,
      role: "service_provider",
    });

    res.status(201).json({
      success: true,
      message: "Service provider added & linked to user successfully!",
      serviceProviderId: newServiceProvider._id,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

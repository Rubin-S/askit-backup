import { User } from "../models/user-model.js";

export const getProfile = async (req, res) => {
  try {
    const userId = req.params.id;
    const user = await User.findById(userId).populate("serviceProviderId");
    if (!user) {
      return res.status(404).json({ message: "User not found! Please login" });
    }
    const profile = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      profilePicture: user.profilePicture,
      phone: user.phone,
      ...(user.serviceProviderId && {
        provider: {
          id: user.serviceProviderId._id,
          professionName: user.serviceProviderId.professionName,
          jobDescription: user.serviceProviderId.jobDescription,
          locationCovered: user.serviceProviderId.locationCovered,
          certifications: user.serviceProviderId.certifications,
          workImages: user.serviceProviderId.workImages,
          rating: user.serviceProviderId.rating,
          services: user.serviceProviderId.services,
          availableWeekends: user.serviceProviderId.availableWeekends,
          experience: user.serviceProviderId.experience,
        },
      }),
    };
    res.status(200).json(profile);
  } catch (error) {
    return res.status(500).json({ message: "server error" });
  }
};

import { Video, Comment } from "../models/user-model.js";
import mongoose, { Types } from "mongoose";
import { extractVideoId } from "../utils/extractVideoId.js";

// Upload videos (Admin only usually)
export const uploadVideos = async (req, res) => {
  try {
    const { videos } = req.body;
    const savedVideos = [];

    for (const vid of videos) {
      const videoId = extractVideoId(vid.youtubeLink);
      if (!videoId) continue;

      const exists = await Video.findOne({ videoId });
      if (exists) continue;

      const newVideo = new Video({
        title: vid.title,
        youtubeLink: vid.youtubeLink,
        videoId,
        description: vid.description,
        postedBy: req.user?._id || null, // optional
      });

      const saved = await newVideo.save();
      savedVideos.push(saved);
    }

    res
      .status(201)
      .json({ message: "Videos uploaded successfully", data: savedVideos });
  } catch (err) {
    res.status(500).json({ message: "Error uploading videos" });
  }
};

// Get how-to-videos with fuzzy and pagination
export const getVideos = async (req, res) => {
  try {
    const { keyword = "", page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    let query = {};
    if (keyword.trim() !== "") {
      query.title = { $regex: keyword, $options: "i" };
    }

    const totalItems = await Video.countDocuments(query);
    const videos = await Video.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({
      data: videos,
      totalItems,
      currentPage: parseInt(page),
      totalPages: Math.ceil(totalItems / limit),
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch videos" });
  }
};

export const getVideoById = async (req, res) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) return res.status(404).json({ error: "Video not found" });
    res.json(video);
  } catch (error) {
    res.status(500).json({ error: "Failed to get video" });
  }
};

export const likeVideo = async (req, res) => {
  try {
    const userId = req.body.userId;
    const video = await Video.findById(req.params.id);

    if (!video) return res.status(404).json({ error: "Video not found" });
    if (video.likedBy.includes(userId)) {
      return res.status(400).json({ error: "You already liked this video" });
    }

    video.likedBy.push(userId);
    video.likes++;
    await video.save();

    res.json({ success: true, likes: video.likes });
  } catch (error) {
    res.status(500).json({ error: "Failed to like video" });
  }
};

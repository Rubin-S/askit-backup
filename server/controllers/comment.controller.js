import { Comment } from "../models/user-model.js";
import mongoose, { Types } from "mongoose";

export const getComments = async (req, res) => {
  try {
    const comments = await Comment.find({ videoId: req.params.videoId }).sort({
      createdAt: -1,
    });
    res.json(comments);
  } catch (error) {
    res.status(500).json({ error: "Failed to get comments" });
  }
};

export const postComment = async (req, res) => {
  try {
    const { videoId, user, text, parentId = null, commentedBy } = req.body;
    const comment = new Comment({ videoId, user, text, parentId, commentedBy });
    await comment.save();
    res.status(201).json(comment);
  } catch (error) {
    res.status(500).json({ error: "Failed to post comment" });
  }
};

export const replyToComment = async (req, res) => {
  try {
    const { parentId, user, text, videoId, commentedBy } = req.body;
    if (!parentId || !user || !text || !videoId) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const reply = new Comment({
      videoId,
      text,
      user,
      parentId: new mongoose.Types.ObjectId(parentId),
      commentedBy: new mongoose.Types.ObjectId(commentedBy),
      createdAt: new Date(),
    });
    await reply.save();
    res.status(201).json(reply);
  } catch (error) {
    res.status(500).json({ error: "Failed to reply" });
  }
};

export const likeComment = async (req, res) => {
  try {
    const commentId = req.params.id;
    const comment = await Comment.findById(commentId);
    const userId = req.body.userId;

    if (!comment) return res.status(404).json({ error: "Comment not found" });
    if (comment.likedBy.includes(userId)) {
      return res.status(400).json({ error: "Already likes" });
    }
    comment.likedBy.push(userId);
    comment.likes++;
    await comment.save();
    return res.status(200).json({ success: true, likes: comment.likes });
  } catch (error) {
    return res.status(500).json({ error: "Failed to like comment" });
  }
};

export const unlikeComment = async (req, res) => {
  try {
    const commentId = req.params.id;
    const { userId } = req.body;

    const comment = await Comment.findById(commentId);

    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }

    if (comment.likedBy && comment.likedBy.includes(userId)) {
      comment.likedBy = comment.likedBy.filter(
        (id) => id.toString() !== userId.toString()
      );
      comment.likes = Math.max(0, comment.likes - 1);
      await comment.save();
      return res.json({ message: "Comment unliked" });
    } else {
      return res
        .status(400)
        .json({ error: "User hasn't liked this comment yet" });
    }
  } catch (error) {
    res.status(500).json({ error: "Failed to unlike comment" });
  }
};

export const deleteComment = async (req, res) => {
  try {
    const userId = req.user._id;
    const commentId = req.params.id;
    const result = await Comment.deleteOne({
      _id: new Types.ObjectId(commentId),
      commentedBy: new Types.ObjectId(userId),
    });
    if (result.deletedCount === 0) {
      return res
        .status(404)
        .json({ message: "Comment not found or Unauthorized user" });
    }
    res.status(200).json({ message: "Comment deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete comment" });
  }
};

export const updateComment = async (req, res) => {
  try {
    const { commentId, text, userId } = req.body;
    if (!commentId || !text || !userId) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const comment = await Comment.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }
    if (comment.commentedBy.toString() !== userId.toString()) {
      return res.status(403).json({ error: "Unauthorized user" });
    }
    comment.text = text;
    await comment.save();
    res.status(200).json({ message: "Comment updated successfully", comment });
  } catch (error) {
    return res
      .status(500)
      .json({ error: "Failed to update comment, please try again later" });
  }
};

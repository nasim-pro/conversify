import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
  senderId: { type: String, required: true, index: true },
  receiverId: { type: String, required: true, index: true },
  message: { type: String, required: true, trim: true, maxlength: 5000 },
  timestamp: { type: Date, default: Date.now },
});

messageSchema.index({ senderId: 1, receiverId: 1, timestamp: -1 });

export const Message = mongoose.model("Message", messageSchema);

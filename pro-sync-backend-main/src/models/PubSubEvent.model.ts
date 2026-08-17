import mongoose, { Schema, Document } from "mongoose";

export interface IPubSubEvent extends Document {
    type: string;
    payload: any;
    senderId: string; // Unique ID of the backend instance that sent this
    createdAt: Date;
}

const PubSubEventSchema: Schema = new Schema({
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    senderId: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, expires: 60 } // TTL: Auto-delete after 60 seconds
});

// Use a capped collection if possible for higher performance, but TTL is fine for now
// To use Capped: { capped: { size: 1024 * 1024, max: 1000 } }
// but changing to capped requires dropping collection, so we'll stick to TTL for safety on existing DBs.

export default mongoose.model<IPubSubEvent>("PubSubEvent", PubSubEventSchema);

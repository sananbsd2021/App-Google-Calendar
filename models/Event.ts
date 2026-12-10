import mongoose, { Document, Model, Schema } from "mongoose";

export const EVENT_COLORS = [
  "blue",
  "emerald",
  "amber",
  "rose",
  "violet",
] as const;

export type EventColorType = (typeof EVENT_COLORS)[number];

export interface IEvent extends Document {
  title: string;
  description: string;
  location: string;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  color: EventColorType;
  reminderMinutes: number | null;
  reminders: number[];
  sentReminders: number[];
  notifiedAt: Date | null;
  ownerId: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const EventSchema = new Schema<IEvent>(
  {
    title: {
      type: String,
      required: [true, "Event title is required"],
      trim: true,
      maxlength: [200, "Event title cannot exceed 200 characters"],
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: [4000, "Description cannot exceed 4000 characters"],
    },
    location: {
      type: String,
      default: "",
      trim: true,
      maxlength: [300, "Location cannot exceed 300 characters"],
    },
    startAt: {
      type: Date,
      required: [true, "Start date/time is required"],
      index: true,
    },
    endAt: {
      type: Date,
      required: [true, "End date/time is required"],
      index: true,
    },
    allDay: {
      type: Boolean,
      default: false,
    },
    color: {
      type: String,
      enum: {
        values: EVENT_COLORS,
        message: "Color must be one of: blue, emerald, amber, rose, violet",
      },
      default: "blue",
    },
    reminderMinutes: {
      type: Number,
      default: null,
      min: [0, "Reminder minutes cannot be negative"],
      max: [43200, "Reminder minutes cannot exceed 30 days"],
    },
    reminders: {
      type: [Number],
      default: [],
    },
    sentReminders: {
      type: [Number],
      default: [],
    },
    notifiedAt: {
      type: Date,
      default: null,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

EventSchema.index({ startAt: 1, endAt: 1 });
EventSchema.index({ ownerId: 1, startAt: 1, endAt: 1 });
EventSchema.index({ reminderMinutes: 1, notifiedAt: 1, startAt: 1 });
EventSchema.index({ reminders: 1, endAt: 1, startAt: 1 });

const Event: Model<IEvent> =
  mongoose.models.Event || mongoose.model<IEvent>("Event", EventSchema);

export default Event;

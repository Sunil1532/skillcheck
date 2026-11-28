import mongoose from 'mongoose';
import crypto from 'node:crypto';

// One multiple-choice question. Exactly one option is correct.
const questionSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true },
  options: {
    type: [String],
    validate: {
      validator: (arr) => arr.length >= 2 && arr.length <= 6,
      message: 'A question needs between 2 and 6 options',
    },
  },
  // Position of the correct option in the options array (0 = first)
  correctIndex: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: function (value) {
        return value < this.options.length;
      },
      message: 'correctIndex must point to one of the options',
    },
  },
  points: { type: Number, default: 1, min: 1 },
});

// A hiring test, created by Claude and edited by the recruiter.
const testSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    durationMinutes: { type: Number, default: 20, min: 1, max: 180 },
    passPercent: { type: Number, default: 60, min: 0, max: 100 },

    // draft = only the recruiter sees it; published = candidates can take it
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },

    // Short random id used in the public candidate link: /t/<shareId>
    shareId: {
      type: String,
      unique: true,
      default: () => crypto.randomBytes(4).toString('hex'),
    },

    questions: {
      type: [questionSchema],
      validate: {
        validator: (arr) => arr.length >= 1 && arr.length <= 50,
        message: 'A test needs between 1 and 50 questions',
      },
    },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

// Total points available, used to turn a raw score into a percentage
testSchema.virtual('totalPoints').get(function () {
  return this.questions.reduce((sum, q) => sum + q.points, 0);
});

export const Test = mongoose.model('Test', testSchema);
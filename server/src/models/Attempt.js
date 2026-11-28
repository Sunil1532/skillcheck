import mongoose from 'mongoose';

// One candidate's submission for one test.
const attemptSchema = new mongoose.Schema(
  {
    // Which test this attempt belongs to
    test: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test',
      required: true,
      index: true,
    },

    candidateName: { type: String, required: true, trim: true },
    candidateEmail: { type: String, required: true, trim: true, lowercase: true },

    // answers[i] = index of the option chosen for question i, or null if skipped
    answers: { type: [Number], default: [] },

    // Filled in by scoring.js at submission time
    score: { type: Number, required: true },       // points earned
    totalPoints: { type: Number, required: true }, // points available
    percent: { type: Number, required: true },     // 0-100, rounded
    passed: { type: Boolean, required: true },

    // Timing: when the candidate opened the test and when they submitted
    startedAt: { type: Date, required: true },
    submittedAt: { type: Date, default: Date.now },
    timeTakenSeconds: { type: Number, required: true },
    // true if submitted after the time limit (kept, but flagged for the recruiter)
    overTime: { type: Boolean, default: false },

    // The recruiter's call, edited on the results page
    decision: {
      type: String,
      enum: ['pending', 'shortlisted', 'rejected'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

// One attempt per email per test, so a candidate can't retake until they score higher
attemptSchema.index({ test: 1, candidateEmail: 1 }, { unique: true });

export const Attempt = mongoose.model('Attempt', attemptSchema);
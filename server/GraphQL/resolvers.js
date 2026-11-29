
import pool from "../config/db.js";
import { requireAuth } from "../middleware/auth.middleware.js";

import {
    registerUser,
    loginUser,
    verifyEmail,
    requestPasswordReset,
    verifyPasswordResetOtp,
    resetPassword,
    toGraphUser,
} from "../services/auth.service.js";

/**
 * GraphQL layer.
 *
 * Auth mutations are thin wrappers over services/auth.service.js — the SAME
 * service the REST /api/auth/* routes use — so validation, OTP handling and
 * token issuance can no longer drift between the two APIs.
 */
const resolvers = {
    Query: {
        me: async (_, __, context) => {
            const user = requireAuth(context.user);

            const result = await pool.query(
                `SELECT id, full_name, email, student_number,
                        role, is_email_verified
                 FROM users WHERE id = $1`,
                [user.id]
            );

            return result.rows[0];
        },

        myTasks: async (_, __, context) => {
            const user = requireAuth(context.user);

            const result = await pool.query(
                `SELECT * FROM tasks
                 WHERE user_id = $1
                 ORDER BY due_at ASC NULLS LAST`,
                [user.id]
            );

            return result.rows;
        },

        sections: async (_, __, context) => {
            requireAuth(context.user);

            const result = await pool.query(
                `SELECT id, name, program, year_level, academic_year,
                created_at::text AS created_at
         FROM sections
         ORDER BY name ASC`
            );

            return result.rows;
        },

        subjects: async (_, __, context) => {
            requireAuth(context.user);

            const result = await pool.query(
                `SELECT id, name, code, description,
                created_at::text AS created_at
         FROM subjects
         ORDER BY name ASC`
            );

            return result.rows;
        },

        sectionMembers: async (_, { sectionId }, context) => {
            requireAuth(context.user);

            const result = await pool.query(
                `SELECT id, user_id, section_id,
                joined_at::text AS joined_at
         FROM section_members
         WHERE section_id = $1
         ORDER BY joined_at ASC`,
                [sectionId]
            );

            return result.rows;
        },
    },

    Mutation: {
        register: async (_, args) => {
            const result = await registerUser({
                fullName: args.full_name,
                email: args.email,
                password: args.password,
                studentNumber: args.student_number,
                role: "student",
            });

            return result.message;
        },

        verifyEmail: async (_, { email, otp }) =>
            verifyEmail({ email, otp }),

        login: async (_, { email, password }) => {
            const result = await loginUser({
                identifier: email,
                password,
            });

            return {
                token: result.accessToken,
                user: toGraphUser(result.user),
            };
        },

        requestPasswordReset: async (_, { email }) => {
            await requestPasswordReset({ email });
            return true;
        },

        verifyPasswordResetOtp: async (_, { email, otp }) =>
            verifyPasswordResetOtp({ email, otp }),

        resetPassword: async (_, { email, otp, newPassword }) =>
            resetPassword({ email, otp, newPassword }),
    },
};

export default resolvers;


import { gql } from "graphql-tag";

const typeDefs = gql`
    type User {
        id: ID!
        full_name: String!
        email: String!
        student_number: String
        role: String!
        is_email_verified: Boolean!
    }

    type Task {
        id: ID!
        title: String!
        description: String
        due_at: String
        priority: String!
        is_completed: Boolean!
    }

    type AuthPayload {
        token: String!
        user: User!
    }

    type Query {
        me: User
        myTasks: [Task!]!
    }

    type Mutation {
        register(
            full_name: String!
            email: String!
            password: String!
            student_number: String
        ): String!

        login(
            email: String!
            password: String!
        ): AuthPayload!

        verifyEmail(email: String!, otp: String!): String!

        requestPasswordReset(email: String!): Boolean!

        verifyPasswordResetOtp(
            email: String!
            otp: String!
        ): Boolean!

        resetPassword(
            email: String!
            otp: String!
            newPassword: String!
        ): Boolean!
    }

    type Section {
        id: ID!
        name: String!
        program: String
        year_level: Int
        academic_year: String
        created_at: String
    }

    type Subject {
        id: ID!
        name: String!
        code: String!
        description: String
        created_at: String
    }

    type SectionMember {
        id: ID!
        user_id: ID!
        section_id: ID!
        joined_at: String
    }

    extend type Query {
        sections: [Section!]!
        subjects: [Subject!]!
        sectionMembers(sectionId: ID!): [SectionMember!]!
    }
`;

export default typeDefs;

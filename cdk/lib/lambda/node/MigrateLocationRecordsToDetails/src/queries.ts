const locationFields = /* GraphQL */ `
    name
    contact {
        name
        telephoneNumber
        mobileNumber
        emailAddress
        ward
        line1
        line2
        line3
        town
        county
        state
        country
        postcode
        what3words
    }
    ward
    line1
    line2
    line3
    town
    county
    state
    country
    postcode
    what3words
    googleMapsPlaceId
`;

const migrationFields = /* GraphQL */ `
    id
    _version
    _deleted
    pickUpLocation {
        ${locationFields}
    }
    dropOffLocation {
        ${locationFields}
    }
    establishmentLocation {
        ${locationFields}
    }
`;

export const listTasks = /* GraphQL */ `
    query ListTasks($limit: Int, $nextToken: String) {
        listTasks(limit: $limit, nextToken: $nextToken) {
            items {
                ${migrationFields}
            }
            nextToken
        }
    }
`;

export const listScheduledTasks = /* GraphQL */ `
    query ListScheduledTasks($limit: Int, $nextToken: String) {
        listScheduledTasks(limit: $limit, nextToken: $nextToken) {
            items {
                ${migrationFields}
            }
            nextToken
        }
    }
`;

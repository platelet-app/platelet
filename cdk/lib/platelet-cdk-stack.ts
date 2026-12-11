import * as cdk from "aws-cdk-lib";
import * as appsync from "aws-cdk-lib/aws-appsync";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as ses from "aws-cdk-lib/aws-ses";
import { Construct } from "constructs";
import { DeleteUserStepFunction } from "./delete-user-step-function-construct";
import { RetryFunctionConstruct } from "./retry-function-construct";
import { UserTakeOutDataStepFunction } from "./user-take-out-data-step-function-construct";
import { CypressTestRole } from "./cypress-test-role-construct";
import { SSMParamsConstruct } from "./ssm-params-construct";
import { RegisterTenantFunctionConstruct } from "./register-tenant-function-construct";
import { ScheduledConstruct } from "./platelet-scheduled-construct";
import { MigrationsConstruct } from "./platelet-migrations-construct";

export class PlateletCdkStack extends cdk.Stack {
    constructor(scope: Construct, id: string, props: cdk.StackProps) {
        super(scope, id, props);
        const appsyncId = this.node.tryGetContext("appsyncId");
        const userPoolId = this.node.tryGetContext("userPoolId");
        const graphQLEndpoint = this.node.tryGetContext("graphQLEndpoint");
        const bucketName = this.node.tryGetContext("bucketName");
        const amplifyEnv = this.node.tryGetContext("amplifyEnv");
        const alertEmail = this.node.tryGetContext("alertEmail");
        const fromEmail = this.node.tryGetContext("fromEmail");
        const domainName = this.node.tryGetContext("domainName");

        if (typeof fromEmail !== "string" || fromEmail.trim() === "") {
            throw new Error('Missing required CDK context: "fromEmail"');
        }
        if (typeof domainName !== "string" || domainName.trim() === "") {
            throw new Error('Missing required CDK context: "domainName"');
        }
        const retryConstructInstance = new RetryFunctionConstruct(
            this,
            "RetryFunction"
        );

        // get the SES identity from the fromEmail
        const domainSplit = fromEmail.split("@")[1];
        const SES = ses.EmailIdentity.fromEmailIdentityName(
            this,
            "SESEmailIdentity",
            domainSplit
        );

        const userPool = cognito.UserPool.fromUserPoolId(
            this,
            "AmplifyUserPool",
            userPoolId
        );

        const SSMParamsConstructInstance = new SSMParamsConstruct(
            this,
            "SSMParams",
            {
                amplifyEnv,
                fromEmail,
                domainName,
            }
        );

        const graphqlAppSync = appsync.GraphqlApi.fromGraphqlApiAttributes(
            this,
            "GraphqlAppSync",
            { graphqlApiId: appsyncId }
        );

        new DeleteUserStepFunction(this, "DeleteUserStepFunction", {
            appsyncId,
            userPoolId,
            graphQLEndpoint,
            bucketName,
            region: this.region,
            amplifyEnv,
            retryFunction: retryConstructInstance.retryFunction,
            alertEmail,
        });

        new UserTakeOutDataStepFunction(this, "UserTakeOutDataStepFunction", {
            appsyncId,
            graphQLEndpoint,
            bucketName,
            region: this.region,
            amplifyEnv,
            alertEmail,
            fromEmailParameterArn: SSMParamsConstructInstance.fromEmailArn,
            sesIdentity: SES,
        });

        new RegisterTenantFunctionConstruct(this, "RegisterTenantFunction", {
            region: this.region,
            graphQLEndpoint,
            userPoolId,
            graphqlAppSync,
            userPoolArn: userPool.userPoolArn,
            fromEmailParameterArn: SSMParamsConstructInstance.fromEmailArn,
            domainNameParameterArn: SSMParamsConstructInstance.domainNameArn,
            amplifyEnv,
            sesIdentity: SES,
        });

        new ScheduledConstruct(this, "ScheduledConstruct", {
            region: this.region,
            graphQLEndpoint,
            graphqlAppSync,
        });

        if (this.node.tryGetContext("createCypressTestingRole") === "true") {
            new CypressTestRole(this, "CypressTestRole", {
                appsyncId,
                userPoolArn: userPool.userPoolArn,
            });
        }

        new MigrationsConstruct(this, "MigrationsConstruct", {
            region: this.region,
            graphqlAppSync,
            graphQLEndpoint,
        });

        // output the SES identity ARN
        // this is needed for custom-policies.json in lambda functions
        new cdk.CfnOutput(this, "SESEmailIdentityArn", {
            value: SES.emailIdentityArn,
        });
    }
}

import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import * as dotenv from "dotenv";
import * as fetch from "node-fetch";
import { parse } from "querystring";
dotenv.config();

const fetchApiToken = async (): Promise<string> => {
  const paramName = process.env.API_TOKEN_PARAM;
  if (!paramName) {
    // Local runs only (`yarn runlocal` with a .env file); deployed stacks set API_TOKEN_PARAM.
    if (process.env.API_TOKEN) {
      return process.env.API_TOKEN;
    }
    throw new Error("API_TOKEN_PARAM is not configured");
  }
  const res = await new SSMClient({}).send(
    new GetParameterCommand({ Name: paramName, WithDecryption: true })
  );
  const token = res.Parameter?.Value;
  if (!token) {
    throw new Error("Formstack API token SSM parameter has no value");
  }
  return token;
};

let cachedApiToken: Promise<string> | undefined;

// Fetched once per cold start; a failed lookup is not cached so it can be retried.
const getApiToken = (): Promise<string> => {
  if (!cachedApiToken) {
    cachedApiToken = fetchApiToken().catch((err) => {
      cachedApiToken = undefined;
      throw err;
    });
  }
  return cachedApiToken;
};

const buildHeaders = (apiToken: string) => ({
  method: "post",
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
    Authorization: `Bearer ${apiToken}`,
  },
});

const parseRequest = (data): object => {
  try {
    return JSON.parse(data.body);
  } catch (e) {
    console.error(`Invalid JSON - failed to parse request body ${data}`, e);
  }
};

const getFormId = (dataBody): string => {
  if (dataBody.formId) {
    console.log("Submission for form", dataBody.formId);
    return dataBody.formId;
  } else {
    console.error("Missing form id in request payload");
  }
};

const getFullUrl = (formId: string): string => {
  return `${process.env.FORMSTACK_URL}/${formId}/submission.json`;
};

// API Gateway requires all responses returned from the lambda to the invoking app to be valid JSON in this format
const formatResponse = (res): object => {
  const respObj = {
    isBase64Encoded: false,
    statusCode: res.status,
    headers: {
      "Access-Control-Allow-Origin": "*"
    },
    body: "null"
  };
  return respObj;
};

export const sendToFormstack = async (data: object) => {
  const parsedDataBody = parseRequest(data);
  const formId: string = getFormId(parsedDataBody);
  const formstackUrl: string = getFullUrl(formId);
  // A token lookup failure propagates so the Lambda fails instead of sending an unauthenticated request.
  const apiToken = await getApiToken();
  const request: object = {
    ...buildHeaders(apiToken),
    body: JSON.stringify(parsedDataBody)
  };

  return await fetch(formstackUrl, request)
    .then(res => {
      return formatResponse(res);
    })
    .catch(err => console.error(`POST request to Formstack failed: ${err}`));
};
